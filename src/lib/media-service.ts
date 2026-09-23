// Media ingestion: receives an uploaded file (+ optional video poster),
// persists it, creates thumbnails, records metadata and dispatches the
// analysis pipeline. Keeps the API route thin and testable.

import type { PrismaClient } from '@prisma/client'
import sharp from 'sharp'
import { saveUpload, StoredFile, StorageError, UploadInput } from './storage'
import { createMedia, processMedia, ensureSettings } from './analysis'
import { MEDIA_TYPE_VIDEO } from './constants'
import { logWarn } from './logger'

export interface MediaIngestInput {
  type: string
  file: UploadInput
  poster?: UploadInput | null
  capturedAt?: Date
  caption?: string | null
  placeName?: string | null
  latitude?: number | null
  longitude?: number | null
  locationName?: string | null
  durationMs?: number | null
  skipAnalysis?: boolean
}

async function findOrCreateLocation(db: PrismaClient, userId: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) return null
  const existing = await db.location.findUnique({ where: { userId_name: { userId, name: trimmed } } })
  if (existing) return existing
  return db.location.create({ data: { userId, name: trimmed } })
}

export async function ingestMedia(db: PrismaClient, userId: string, input: MediaIngestInput) {
  await ensureSettings(db, userId)

  const stored = await saveUpload(userId, input.file)
  let thumbnailKey: string | null = null
  let width: number | null = null
  let height: number | null = null
  let durationMs: number | null = null

  if (input.type === MEDIA_TYPE_VIDEO) {
    // The client sends a poster frame for videos (we never stream video to AI).
    if (input.poster) {
      const poster = await saveUpload(userId, input.poster)
      thumbnailKey = poster.url.replace(/^\//, '')
    }
    durationMs = 0
    // Extract duration hint if available on the input payload (set by client).
  } else {
    const meta = await imageMetadata(input.file.buffer)
    width = meta.width
    height = meta.height
    thumbnailKey = await makeThumbnail(userId, input.file)
  }

  const locationId = input.locationName ? (await findOrCreateLocation(db, userId, input.locationName))?.id ?? null : null

  const media = await createMedia(db, {
    userId,
    type: input.type,
    fileName: input.file.name,
    storeKey: stored.key,
    mimeType: input.file.mimeType,
    sizeBytes: input.file.sizeBytes,
    thumbnailKey,
    width,
    height,
    durationMs,
    capturedAt: input.capturedAt ?? new Date(),
    caption: input.caption,
    latitude: input.latitude,
    longitude: input.longitude,
    placeName: input.placeName,
    locationId,
  })

  if (!input.skipAnalysis) {
    await processMedia(db, media.id)
  }

  return db.media.findUniqueOrThrow({
    where: { id: media.id },
    include: {
      detections: {
        orderBy: { confidence: 'desc' },
        include: { object: { select: { id: true, name: true } }, confirmation: true },
      },
      location: true,
    },
  })
}

async function imageMetadata(buffer: Buffer): Promise<{ width: number | null; height: number | null }> {
  try {
    const meta = await sharp(buffer).metadata()
    return { width: meta.width ?? null, height: meta.height ?? null }
  } catch {
    return { width: null, height: null }
  }
}

const THUMB_WIDTH = 560
const THUMB_HEIGHT = 400

async function makeThumbnail(userId: string, file: UploadInput): Promise<string | null> {
  try {
    const buffer = await sharp(file.buffer)
      .rotate()
      .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover' })
      .jpeg({ quality: 78 })
      .toBuffer()
    const stored: StoredFile = await saveUpload(userId, {
      name: `thumb-${file.name}`,
      mimeType: 'image/jpeg',
      sizeBytes: buffer.length,
      buffer,
    })
    return stored.key
  } catch (error) {
    logWarn('ingestMedia', `thumbnail failed: ${String(error)}`)
    return null
  }
}

export class InvalidMediaError extends StorageError {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidMediaError'
  }
}

export const isImageMime = (mime: string) => mime.startsWith('image/')
export const isVideoMime = (mime: string) => mime.startsWith('video/')