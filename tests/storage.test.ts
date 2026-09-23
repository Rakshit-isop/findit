import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  assertSafeUserId,
  assertSafeMime,
  assertSafeSize,
  resolveKey,
  saveUpload,
  readStored,
  deleteStored,
  deleteUserMedia,
  listUserKeys,
  StorageError,
} from '../src/lib/storage'
import { MAX_UPLOAD_BYTES } from '../src/lib/constants'

const USER = 'teststor0001'
const FILE = { name: 'pixel.jpg', mimeType: 'image/jpeg', sizeBytes: 8, buffer: Buffer.from('jfifdata') }

describe('storage guards', () => {
  it('rejects unsafe user ids', () => {
    expect(() => assertSafeUserId('UP')).toThrow(StorageError)
    expect(() => assertSafeUserId('../../..')).toThrow(StorageError)
    expect(() => assertSafeUserId(USER)).not.toThrow()
  })

  it('rejects unsafe mime types', () => {
    expect(() => assertSafeMime('text/html')).toThrow(StorageError)
    expect(() => assertSafeMime('image/jpeg')).not.toThrow()
    expect(() => assertSafeMime('video/mp4')).not.toThrow()
  })

  it('rejects empty and oversized files', () => {
    expect(() => assertSafeSize(0)).toThrow(StorageError)
    expect(() => assertSafeSize(MAX_UPLOAD_BYTES + 1)).toThrow(StorageError)
    expect(() => assertSafeSize(100)).not.toThrow()
  })

  it('blocks path traversal in storage keys', () => {
    expect(() => resolveKey('uploads/alice/../../evil.jpg')).toThrow(StorageError)
    expect(() => resolveKey('/etc/passwd')).toThrow(StorageError)
  })
})

describe('storage roundtrip', () => {
  beforeAll(async () => {
    await deleteUserMedia(USER).catch(() => undefined)
  })
  afterAll(async () => {
    await deleteUserMedia(USER).catch(() => undefined)
  })

  it('saves, reads and lists files under the user directory', async () => {
    const stored = await saveUpload(USER, FILE)
    expect(stored.key.startsWith(`uploads/${USER}/`)).toBe(true)
    expect(stored.key.endsWith('.jpg')).toBe(true)
    const raw = await readStored(stored.key)
    expect(raw.equals(FILE.buffer)).toBe(true)
    expect(await listUserKeys(USER)).toEqual([stored.key])
  })

  it('deletes stored files', async () => {
    const stored = await saveUpload(USER, { ...FILE, sizeBytes: 9, buffer: Buffer.from('longer...') })
    await deleteStored(stored.key)
    await expect(readStored(stored.key)).rejects.toThrow()
  })

  it('enforces user separation and mime at write time', async () => {
    await expect(saveUpload('UPPER_case_bad', FILE)).rejects.toThrow(StorageError)
    await expect(saveUpload(USER, { ...FILE, mimeType: 'application/pdf' })).rejects.toThrow(StorageError)
  })
})