import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { withDb } from './helpers/db'
import { parseQuery, findLastSightings, objectHistory } from '../src/lib/search'
import { createMedia } from '../src/lib/analysis'
import { saveUpload, deleteUserMedia } from '../src/lib/storage'
import { embedText, detectionEmbeddingText } from '../src/lib/ai/embeddings'
import { MEDIA_TYPE_PHOTO } from '../src/lib/constants'

const USER_A = 'findusersearch1'
const USER_B = 'findusersearch2'

const IMAGE = {
  name: 'photo.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 6,
  buffer: Buffer.from('AAAAAA'),
}

async function rememberHeadphones(db: PrismaClient, userId: string) {
  const stored = await saveUpload(userId, IMAGE)
  const media = await createMedia(db, {
    userId,
    type: MEDIA_TYPE_PHOTO,
    fileName: IMAGE.name,
    storeKey: stored.key,
    mimeType: IMAGE.mimeType,
    sizeBytes: IMAGE.sizeBytes,
  })
  const emb = await embedText(detectionEmbeddingText({ label: 'black over-ear headphones', category: 'audio', color: 'black', brand: 'Sony', model: 'WH-1000XM5' }))
  const obj = await db.object.create({
    data: {
      userId,
      name: 'My black headphones',
      autoName: 'black over-ear headphones',
      category: 'audio',
      color: 'black',
      brand: 'Sony',
      model: 'WH-1000XM5',
      confirmed: true,
      thumbnailUrl: null,
      embedding: JSON.stringify(emb.vector),
      embeddingModel: emb.model,
    },
  })
  await db.detection.create({
    data: {
      userId,
      mediaId: media.id,
      objectId: obj.id,
      label: 'black over-ear headphones',
      category: 'audio',
      color: 'black',
      brand: 'Sony',
      model: 'WH-1000XM5',
      confidence: 0.9,
      embedding: JSON.stringify(emb.vector),
      embeddingModel: emb.model,
      status: 'CONFIRMED',
      capturedAt: new Date(Date.now() - 60_000),
    },
  })
  return { media, obj }
}

async function rememberKeysUnconfirmed(db: PrismaClient, userId: string) {
  const stored = await saveUpload(userId, { ...IMAGE, name: 'keys.jpg' })
  const media = await createMedia(db, {
    userId,
    type: MEDIA_TYPE_PHOTO,
    fileName: 'keys.jpg',
    storeKey: stored.key,
    mimeType: IMAGE.mimeType,
    sizeBytes: IMAGE.sizeBytes,
  })
  const emb = await embedText(detectionEmbeddingText({ label: 'metal key ring with keys', category: 'keys', color: 'silver' }))
  await db.detection.create({
    data: {
      userId,
      mediaId: media.id,
      objectId: null,
      label: 'metal key ring with keys',
      category: 'keys',
      color: 'silver',
      confidence: 0.9,
      embedding: JSON.stringify(emb.vector),
      embeddingModel: emb.model,
      status: 'UNCONFIRMED',
      capturedAt: new Date(),
    },
  })
}

beforeAll(async () => {
  await withDb(async (db) => {
    await db.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } })
  })
  await Promise.all([deleteUserMedia(USER_A), deleteUserMedia(USER_B)]).catch(() => undefined)
})

afterAll(async () => {
  await Promise.all([deleteUserMedia(USER_A), deleteUserMedia(USER_B)]).catch(() => undefined)
})

async function seedUsers(db: PrismaClient) {
  await db.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } })
  await db.user.createMany({
    data: [
      { id: USER_A, email: 'a@test.dev', password: 'x', name: 'A' },
      { id: USER_B, email: 'b@test.dev', password: 'x', name: 'B' },
    ],
  })
}

describe('parseQuery', () => {
  it('extracts tokens, color and category', () => {
    const q = parseQuery('Where are my black headphones?')
    expect(q.tokens).toEqual(['black', 'headphones'])
    expect(q.color).toBe('black')
    expect(q.category).toBe('audio')
  })

  it('ignores queries with no meaningful tokens', () => {
    expect(parseQuery('where are the things').tokens).toEqual(['things'])
  })
})

describe('findLastSightings', () => {
  it('finds an object from a natural-language query', async () => {
    await withDb(async (db) => {
      await seedUsers(db)
      await rememberHeadphones(db, USER_A)

      const results = await findLastSightings(db, USER_A, 'where are my black headphones')
      expect(results.length).toBeGreaterThan(0)
      const hit = results[0]
      expect(hit.kind).toBe('object')
      expect(hit.displayName).toBe('My black headphones')
      expect(hit.matchScore).toBeGreaterThan(0.5)
      expect(hit.confidenceLevel).toBe('high')
      expect(hit.lastSighting).not.toBeNull()
    })
  })

  it('never returns another users stored memories', async () => {
    await withDb(async (db) => {
      await seedUsers(db)
      await rememberHeadphones(db, USER_A)
      await rememberHeadphones(db, USER_B)

      const forA = await findLastSightings(db, USER_A, 'black headphones')
      const forB = await findLastSightings(db, USER_B, 'black headphones')
      expect(forA.length).toBeGreaterThan(0)
      expect(forB.length).toBeGreaterThan(0)
      expect(forA.map((r) => r.id).every((id) => !forB.map((r) => r.id).includes(id))).toBe(true)
    })
  })

  it('surfaces unconfirmed candidates', async () => {
    await withDb(async (db) => {
      await seedUsers(db)
      await rememberHeadphones(db, USER_A)
      await rememberKeysUnconfirmed(db, USER_A)

      const results = await findLastSightings(db, USER_A, 'where are my keys')
      const keys = results.find((r) => r.kind === 'detection')
      expect(keys).toBeDefined()
      expect(keys?.displayName).toContain('keys')
      expect(keys?.confidenceLevel).toBe('medium')
    })
  })

  it('returns nothing for unrelated queries', async () => {
    await withDb(async (db) => {
      await seedUsers(db)
      await rememberHeadphones(db, USER_A)

      const results = await findLastSightings(db, USER_A, 'blue water bottle')
      expect(results.some((r) => r.matchScore >= 0.5)).toBe(false)
    })
  })
})

describe('objectHistory', () => {
  it('returns the chronological sighting trail for a user\u2019s own object', async () => {
    await withDb(async (db) => {
      await seedUsers(db)
      const { obj } = await rememberHeadphones(db, USER_A)

      const history = await objectHistory(db, USER_A, obj.id)
      expect(history.length).toBe(1)
      expect(history[0].capturedAt).toBeTruthy()

      const forged = await objectHistory(db, USER_B, obj.id)
      expect(forged).toEqual([])
    })
  })
})