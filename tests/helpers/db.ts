import { PrismaClient } from '@prisma/client'

const URL = process.env.TEST_DATABASE_URL ?? 'file:./tests/.tmp/test.db'

export function testDb(): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: URL } } })
}

/** Runs a callback with a fresh PrismaClient and always disconnects. */
export async function withDb<T>(fn: (db: PrismaClient) => Promise<T>): Promise<T> {
  const db = testDb()
  try {
    return await fn(db)
  } finally {
    await db.$disconnect().catch(() => undefined)
  }
}