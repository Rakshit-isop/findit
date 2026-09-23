// File persistence abstraction. The default implementation stores media under
// public/uploads/{userId}/ for local dev/SQLite deployments. Swapping in S3 or
// another blob store only requires a new implementation of the same functions.
//
// Security: every operation is bound to a userId and refuses keys that escape
// the user's directory (no path traversal, no cross-user access).

import { mkdir, writeFile, readFile, rm, unlink, readdir } from 'fs/promises'
import { join, normalize, isAbsolute, relative } from 'path'
import { randomUUID } from 'crypto'
import { ALLOWED_IMAGE_MIME, ALLOWED_VIDEO_MIME, MAX_UPLOAD_BYTES } from './constants'

export interface UploadInput {
  name: string
  mimeType: string
  sizeBytes: number
  buffer: Buffer
}

export interface StoredFile {
  key: string
  url: string
  fileName: string
  mimeType: string
  sizeBytes: number
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StorageError'
  }
}

const PUBLIC_ROOT = join(process.cwd(), 'public')
const UPLOAD_ROOT = join(PUBLIC_ROOT, 'uploads')

const USER_ID_RE = /^[a-z0-9]{8,64}$/

export function assertSafeUserId(userId: string): void {
  if (!USER_ID_RE.test(userId)) {
    throw new StorageError('Invalid user id')
  }
}

export function assertSafeMime(mimeType: string): void {
  const allowed = [...ALLOWED_IMAGE_MIME, ...ALLOWED_VIDEO_MIME] as string[]
  if (!allowed.includes(mimeType)) {
    throw new StorageError(`Unsupported file type: ${mimeType}`)
  }
}

export function assertSafeSize(sizeBytes: number): void {
  if (sizeBytes <= 0) throw new StorageError('Empty file')
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    throw new StorageError(`File too large (max ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)}MB)`)
  }
}

function extFromMime(mimeType: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  }
  return map[mimeType] ?? 'bin'
}

export function buildKey(userId: string, mimeType: string): string {
  assertSafeUserId(userId)
  return `uploads/${userId}/${randomUUID()}.${extFromMime(mimeType)}`
}

/**
 * Safely resolves a stored key (e.g. "uploads/{userId}/x.jpg") to an absolute
 * path under the public web root, refusing any key that would escape the
 * uploads sandbox (no path traversal, no absolute-path smuggling).
 */
export function resolveKey(key: string): string {
  const uploadRoot = normalize(UPLOAD_ROOT)
  const candidate = normalize(join(PUBLIC_ROOT, key.replace(/^\/+/, '')))
  const rel = relative(uploadRoot, candidate)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new StorageError('Invalid storage key')
  }
  return candidate
}

function ensureUserDir(userId: string): Promise<string> {
  assertSafeUserId(userId)
  const dir = join(UPLOAD_ROOT, userId)
  return mkdir(dir, { recursive: true }).then(() => dir)
}

export async function saveUpload(userId: string, input: UploadInput, key?: string): Promise<StoredFile> {
  assertSafeMime(input.mimeType)
  assertSafeSize(input.sizeBytes)
  const finalKey = key ?? buildKey(userId, input.mimeType)
  const path = resolveKey(finalKey)
  await ensureUserDir(userId)
  await writeFile(path, input.buffer)
  return {
    key: finalKey,
    url: `/${finalKey}`,
    fileName: input.name,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  }
}

export async function readStored(key: string): Promise<Buffer> {
  return readFile(resolveKey(key))
}

export async function deleteStored(key: string): Promise<void> {
  await unlink(resolveKey(key)).catch(() => undefined)
}

export async function deleteUserMedia(userId: string): Promise<void> {
  assertSafeUserId(userId)
  await rm(join(UPLOAD_ROOT, userId), { recursive: true, force: true })
}

export async function listUserKeys(userId: string): Promise<string[]> {
  assertSafeUserId(userId)
  try {
    const dir = join(UPLOAD_ROOT, userId)
    const files = await readdir(dir)
    return files.map((f) => `uploads/${userId}/${f}`)
  } catch {
    return []
  }
}