import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { withDb } from './helpers/db'
import { exportUserData, deleteAllUserData } from '../src/lib/privacy'
import { deleteUserMedia, saveUpload } from '../src/lib/storage'

const USER_A = 'viewerprivacy1'

async function seed(db: PrismaClient) {
  await db.user.deleteMany({
    where: { id: { in: [USER_A, 'viewerprivacy2'] } },
  })
  const user = await db.user.create({
    data: { id: USER_A, email: 'privacy@test.dev', password: 'hash', name: 'Private' },
  })
  const stored = await saveUpload(USER_A, {
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 6,
    buffer: Buffer.from('AAAAAA'),
  })
  const media = await db.media.create({
    data: {
      userId: USER_A,
      type: 'PHOTO',
      fileName: 'photo.jpg',
      storeKey: stored.key,
      mimeType: 'image/jpeg',
      sizeBytes: 6,
      capturedAt: new Date(),
      analysisState: 'COMPLETED',
      description: 'a desk',
    },
  })
  const obj = await db.object.create({
    data: { userId: USER_A, name: 'My headphones', autoName: 'headphones', category: 'audio', confirmed: true },
  })
  await db.detection.create({
    data: {
      userId: USER_A,
      mediaId: media.id,
      objectId: obj.id,
      label: 'headphones',
      category: 'audio',
      confidence: 0.9,
      status: 'CONFIRMED',
      capturedAt: new Date(),
    },
  })
  await db.location.create({ data: { userId: USER_A, name: 'Desk', kind: 'home' } })
  await db.notification.create({ data: { userId: USER_A, type: 'OBJECT_MATCH', title: 'Possible match' } })
  return { user, media, obj }
}

beforeAll(async () => {
  await withDb(async (db) => {
    await db.user.deleteMany({ where: { id: { in: [USER_A, 'viewerprivacy2'] } } })
  })
  await deleteUserMedia(USER_A).catch(() => undefined)
})

afterAll(async () => {
  await deleteUserMedia(USER_A).catch(() => undefined)
})

describe('exportUserData', () => {
  it('exports per-user data scoped to the account', async () => {
    await withDb(async (db) => {
      const { user } = await seed(db)
      const out = await exportUserData(db, user.id)
      expect(out.schemaVersion).toBe(1)
      expect(out.user.email).toBe('privacy@test.dev')
      expect(out.media.length).toBe(1)
      expect(out.objects.length).toBe(1)
      expect(out.detections.length).toBe(1)
      expect(out.locations.length).toBe(1)
      expect(out.notifications.length).toBe(1)
    })
  })

  it('does not leak another users data', async () => {
    await withDb(async (db) => {
      const { user } = await seed(db)
      await db.user.create({ data: { id: 'viewerprivacy2', email: 'other@test.dev', password: 'x', name: 'Other' } })
      const out = await exportUserData(db, 'viewerprivacy2')
      expect(out.user.email).toBe('other@test.dev')
      expect(out.objects).toHaveLength(0)
      expect(out.media).toHaveLength(0)
      expect(out.detections).toHaveLength(0)
      expect(user.id).toBe(USER_A)
    })
  })
})

describe('deleteAllUserData', () => {
  it('removes all memories, detections and stored files but keeps the account', async () => {
    await withDb(async (db) => {
      const { user } = await seed(db)
      await deleteAllUserData(db, user.id)
      expect(user.id).toBe(USER_A)
      expect(await db.media.count({ where: { userId: user.id } })).toBe(0)
      expect(await db.object.count({ where: { userId: user.id } })).toBe(0)
      expect(await db.detection.count({ where: { userId: user.id } })).toBe(0)
      expect(await db.location.count({ where: { userId: user.id } })).toBe(0)
      expect(await db.notification.count({ where: { userId: user.id } })).toBe(0)
      expect(await db.user.count({ where: { id: user.id } })).toBe(1)
    })
  })
})