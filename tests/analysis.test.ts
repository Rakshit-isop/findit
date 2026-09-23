import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { withDb } from './helpers/db'
import { createMedia, processMedia, confirmDetection, prettifyLabel } from '../src/lib/analysis'
import { saveUpload, deleteUserMedia } from '../src/lib/storage'
import { objectHistory } from '../src/lib/search'
import { MEDIA_TYPE_PHOTO, CONFIRM_CONFIRM, CONFIRM_RENAME, ANALYSIS_COMPLETED } from '../src/lib/constants'

const IMAGE = { name: 'photo.jpg', mimeType: 'image/jpeg', sizeBytes: 7, buffer: Buffer.from('jfifimage') }

const USERS = ['findtest0001', 'findtest0002', 'findtest0003', 'findtest0005', 'findtest0006']

async function capture(db: PrismaClient, userId: string, settings: { cloud: boolean } = { cloud: false }) {
  const stored = await saveUpload(userId, IMAGE)
  const media = await createMedia(db, {
    userId,
    type: MEDIA_TYPE_PHOTO,
    fileName: IMAGE.name,
    storeKey: stored.key,
    mimeType: IMAGE.mimeType,
    sizeBytes: IMAGE.sizeBytes,
  })
  await db.settings.update({
    where: { userId },
    data: {
      autoAnalysis: true,
      autoMatch: true,
      cloudProcessingEnabled: settings.cloud,
      notificationsEnabled: true,
    },
  })
  await processMedia(db, media.id)
  return media
}

beforeAll(async () => {
  await withDb(async (db) => {
    await db.user.deleteMany({ where: { id: { in: USERS } } })
    await db.user.createMany({ data: USERS.map((u, i) => ({ id: u, email: `${u}@test.dev`, password: 'x', name: `U${i}` })) })
  })
  await Promise.all(USERS.map((u) => deleteUserMedia(u))).catch(() => undefined)
})

afterAll(async () => {
  await Promise.all(USERS.map((u) => deleteUserMedia(u))).catch(() => undefined)
})

describe('capture → analyze → remember', () => {
  it('analyzes a photo, then confirmation creates a remembered object', async () => {
    await withDb(async (db) => {
      const media = await capture(db, 'findtest0001')

      const row = await db.media.findUnique({ where: { id: media.id } })
      expect(row?.analysisState).toBe(ANALYSIS_COMPLETED)

      const detections = await db.detection.findMany({ where: { mediaId: media.id }, orderBy: { confidence: 'desc' } })
      expect(detections.length).toBeGreaterThan(0)
      const first = detections[0]
      expect(first.userId).toBe('findtest0001')
      expect(first.status).toBe('UNCONFIRMED')
      expect(first.objectId).toBeNull()
      expect(first.embeddingModel).toBe('lite-hash-128')

      const { ok, objectId } = await confirmDetection(db, first.userId, first.id, { decision: CONFIRM_CONFIRM })
      expect(ok).toBe(true)
      const obj = await db.object.findUnique({ where: { id: objectId! } })
      expect(obj?.name).toBe(prettifyLabel(first.label))
      expect(obj?.confirmed).toBe(true)
      expect(obj?.embedding).toBeTruthy()

      const linked = await db.detection.findUnique({ where: { id: first.id } })
      expect(linked?.status).toBe('CONFIRMED')
      expect(linked?.objectId).toBe(objectId)
    })
  })

  it('reprocessing is idempotent and a repeat capture auto-links to the same object', async () => {
    await withDb(async (db) => {
      const m1 = await capture(db, 'findtest0002')
      await processMedia(db, m1.id)
      const afterRescan = await db.detection.count({ where: { mediaId: m1.id } })
      expect(afterRescan).toBeGreaterThan(0)

      const det1 = (await db.detection.findFirst({ where: { mediaId: m1.id } }))!
      const { objectId } = await confirmDetection(db, det1.userId, det1.id, { decision: CONFIRM_CONFIRM })

      // Same image again → same deterministic detections → high-tier auto link.
      const m2 = await capture(db, 'findtest0002')
      const det2 = await db.detection.findFirst({ where: { mediaId: m2.id } })
      expect(det2?.objectId).toBe(objectId)
      expect(det2?.status).toBe('CONFIRMED')
      expect(det2?.matchConfidence ?? 0).toBeGreaterThan(0.72)

      const history = await objectHistory(db, 'findtest0002', objectId!)
      expect(history.length).toBe(2)
    })
  })

  it('renames create a custom object name', async () => {
    await withDb(async (db) => {
      const media = await capture(db, 'findtest0003')
      const det = (await db.detection.findFirst({ where: { mediaId: media.id } }))!
      const { objectId } = await confirmDetection(db, det.userId, det.id, {
        decision: CONFIRM_RENAME,
        customName: 'My studio headphones',
      })
      const obj = await db.object.findUnique({ where: { id: objectId! } })
      expect(obj?.name).toBe('My studio headphones')
      expect(obj?.confirmed).toBe(true)
    })
  })

  it('keeps objects strictly per-user even with identical captures', async () => {
    await withDb(async (db) => {
      const [m5, m6] = await Promise.all([
        capture(db, 'findtest0005'),
        capture(db, 'findtest0006'),
      ])

      const confirm = async (mediaId: string) => {
        const det = (await db.detection.findFirst({ where: { mediaId } }))!
        const { objectId } = await confirmDetection(db, det.userId, det.id, { decision: CONFIRM_CONFIRM })
        return objectId!
      }
      const [o5, o6] = await Promise.all([confirm(m5.id), confirm(m6.id)])
      expect(o5).not.toBe(o6)

      const count5 = await db.object.count({ where: { userId: 'findtest0005' } })
      const count6 = await db.object.count({ where: { userId: 'findtest0006' } })
      expect(count5).toBe(1)
      expect(count6).toBe(1)

      // Neither user can see the other's memory history.
      expect(await objectHistory(db, 'findtest0005', o6)).toEqual([])
      expect(await objectHistory(db, 'findtest0006', o5)).toEqual([])
    })
  })
})