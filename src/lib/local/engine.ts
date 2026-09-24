// On-device capture → analyze → remember pipeline. Everything runs in the
// phone's browser; the only network call is the optional, stateless AI relay
// (send a small image, get back a description — nothing is stored server-side).

import type { AnalysisResult } from '../ai/types'
import { LocalVisionProvider } from '../ai/local'
import { liteVector, EMBEDDING_MODEL_LITE, detectionEmbeddingText } from '../ai/embeddings'
import { rankObjectMatches, tierFor } from '../ai/matcher'
import { uniqid, putBlob, getBlob, putMedia, updateMedia, getMedia, putDetection, updateDetection, getDetection, listDetectionsForMedia, listDetectionsForObject, putObject, updateObject, getObject, listObjects, getSettings, putNotification, deleteDetectionEntry, deleteObjectEntry, bumpDb } from './db'
import type { LocalMedia, LocalObject, LocalDetection, LocalSettings, LocalNotification } from './types'
import { readImageSize, makeThumbnailBlob, smallPngDataUrl } from './image'

const MAX_DETECTIONS_STORED = 12
const localVision = new LocalVisionProvider()

export interface SaveCaptureInput {
  file: Blob
  fileName?: string
  type: 'PHOTO' | 'VIDEO'
  durationMs?: number
  poster?: Blob | null
}

/**
 * Stores a capture (photo or video + poster) entirely on the device and runs
 * the analysis pipeline. Returns the new media id.
 */
export async function saveCapture(input: SaveCaptureInput): Promise<string> {
  const file = input.file
  const mimeType = file.type || 'image/jpeg'
  const now = new Date().toISOString()
  const mediaId = uniqid('m')

  const visual = input.type === 'VIDEO' ? (input.poster ?? null) : file
  let dims: { width: number | null; height: number | null } = { width: null, height: null }
  let thumb: Blob | null = null
  if (visual) {
    try {
      const size = await readImageSize(visual)
      dims = { width: size.width || null, height: size.height || null }
    } catch {
      // dimensions are optional
    }
    thumb = await makeThumbnailBlob(visual)
  }

  await putBlob(mediaId, 'original', file)
  if (thumb) await putBlob(mediaId, 'thumb', thumb)

  const media: LocalMedia = {
    id: mediaId,
    type: input.type,
    fileName: input.fileName || (input.type === 'VIDEO' ? `video-${now}.mp4` : `photo-${now}.jpg`),
    mimeType,
    sizeBytes: file.size,
    width: dims.width,
    height: dims.height,
    durationMs: input.durationMs ?? null,
    caption: null,
    description: null,
    placeName: null,
    sceneTags: [],
    capturedAt: now,
    createdAt: now,
    analysisState: 'PENDING',
    analysisError: null,
    visionModel: null,
    embedding: null,
    embeddingModel: null,
  }
  await putMedia(media)

  await analyzeMedia(mediaId)
  return mediaId
}

async function runVision(visual: Blob, settings: LocalSettings): Promise<AnalysisResult> {
  const smallImage = await smallPngDataUrl(visual)
  // Cloud is the user's explicit opt-in AND requires connectivity. The relay
  // keeps nothing; on any failure we fall back to the on-device detector.
  if (settings.cloudProcessingEnabled && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: smallImage, mimeType: 'image/png' }),
        signal: AbortSignal.timeout(60_000),
      })
      if (res.ok) {
        const result = (await res.json()) as AnalysisResult
        if (result && Array.isArray(result.detections)) return result
      }
    } catch {
      // fall through to local
    }
  }
  return localVision.analyze({ imageDataUrl: smallImage })
}

export async function analyzeMedia(mediaId: string): Promise<void> {
  const media = await getMedia(mediaId)
  if (!media) return
  const settings = await getSettings()

  await updateMedia(mediaId, { analysisState: 'PROCESSING', analysisError: null })

  const original = await getBlob(mediaId, 'original')
  const visual = (await getBlob(mediaId, 'thumb')) ?? original
  if (!settings.autoAnalysis || !visual) {
    await updateMedia(mediaId, { analysisState: 'SKIPPED' })
    bumpDb()
    return
  }

  try {
    const analysis = await runVision(visual, settings)

    const sceneText = [analysis.description, ...analysis.sceneTags].join(' ').trim()
    const sceneEmbedding = sceneText ? liteVector(sceneText) : null

    await updateMedia(mediaId, {
      analysisState: 'COMPLETED',
      analysisError: null,
      sceneTags: analysis.sceneTags,
      description: analysis.description || media.caption || null,
      placeName: analysis.placeName?.trim() || media.placeName,
      visionModel: analysis.visionModel,
      embedding: sceneEmbedding,
      embeddingModel: sceneEmbedding ? EMBEDDING_MODEL_LITE : null,
    })

    const detections = analysis.detections.slice(0, MAX_DETECTIONS_STORED)
    await deleteDetectionsForMediaSafe(mediaId)

    const existingObjects = settings.autoMatch ? await objectMatchTargets() : []

    for (const detection of detections) {
      const embedding = liteVector(
        detectionEmbeddingText({
          label: detection.label,
          category: detection.category,
          color: detection.color,
          brand: detection.brand,
          model: detection.model,
          attributes: detection.attributes,
        }),
      )
      const detId = uniqid('d')
      const det: LocalDetection = {
        id: detId,
        mediaId,
        objectId: null,
        label: detection.label,
        category: detection.category,
        confidence: detection.confidence,
        boundingBoxJson: detection.boundingBoxes.length ? JSON.stringify(detection.boundingBoxes[detection.boundingBoxes.length - 1]) : null,
        color: detection.color ?? null,
        brand: detection.brand ?? null,
        model: detection.model ?? null,
        features: detection.attributes,
        embedding,
        embeddingModel: EMBEDDING_MODEL_LITE,
        status: 'UNCONFIRMED',
        matchConfidence: null,
        matchMethod: null,
        capturedAt: media.capturedAt,
        createdAt: new Date().toISOString(),
      }
      await putDetection(det)

      if (!settings.autoMatch) continue
      const matches = rankObjectMatches(
        {
          label: detection.label,
          category: detection.category,
          color: detection.color,
          brand: detection.brand,
          model: detection.model,
          embedding,
          embeddingModel: EMBEDDING_MODEL_LITE,
        },
        existingObjects,
      )
      const best = matches[0]
      if (!best) continue
      const tier = tierFor(best.confidence)
      if (tier === 'high') {
        await linkDetection(detId, best.objectId, {
          status: 'CONFIRMED',
          matchConfidence: best.confidence,
          matchMethod: best.method,
        })
      } else if (tier === 'medium') {
        await updateDetection(detId, {
          objectId: best.objectId,
          status: 'UNCONFIRMED',
          matchConfidence: best.confidence,
          matchMethod: best.method,
        })
        await recomputeObjectEmbedding(best.objectId)
        if (settings.notificationsEnabled) {
          const object = await getObject(best.objectId)
          if (object) {
            const note: LocalNotification = {
              id: uniqid('n'),
              type: 'OBJECT_MATCH',
              title: `Is this your ${object.name}?`,
              body: `We found a possible match in a new capture.`,
              dataJson: JSON.stringify({ detectionId: detId, objectId: best.objectId }),
              read: false,
              createdAt: new Date().toISOString(),
            }
            await putNotification(note)
          }
        }
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await updateMedia(mediaId, { analysisState: 'FAILED', analysisError: message })
  }
  bumpDb()
}

async function deleteDetectionsForMediaSafe(mediaId: string): Promise<void> {
  for (const d of await listDetectionsForMedia(mediaId)) {
    if (d.objectId) await recomputeObjectEmbedding(d.objectId)
    await deleteDetectionEntry(d.id)
  }
}

/** Confirmed detections aggregated into one embedding per object. */
export async function recomputeObjectEmbedding(objectId: string): Promise<void> {
  const detections = (await listDetectionsForObject(objectId)).filter(
    (d) => d.status === 'CONFIRMED' || d.status === 'ASSIGNED',
  )
  const vectors = detections.filter((d) => d.embedding && d.embeddingModel === EMBEDDING_MODEL_LITE).map((d) => d.embedding as number[])

  if (!vectors.length) {
    await updateObject(objectId, { embedding: null, embeddingModel: null, confirmed: detections.length > 0 })
    return
  }

  const dim = vectors[0].length
  const sum = new Array<number>(dim).fill(0)
  for (const vec of vectors) for (let i = 0; i < dim; i++) sum[i] += vec[i]
  let norm = 0
  for (const v of sum) norm += v * v
  norm = Math.sqrt(norm) || 1
  const normalized = sum.map((v) => v / norm)
  await updateObject(objectId, {
    embedding: normalized,
    embeddingModel: EMBEDDING_MODEL_LITE,
    confirmed: vectors.length > 0,
  })
}

async function linkDetection(
  detectionId: string,
  objectId: string,
  opts: { status: LocalDetection['status']; matchConfidence: number; matchMethod: string },
): Promise<void> {
  await updateDetection(detectionId, {
    objectId,
    status: opts.status,
    matchConfidence: opts.matchConfidence,
    matchMethod: opts.matchMethod,
  })
  await recomputeObjectEmbedding(objectId)
}

export async function objectMatchTargets() {
  const objects = await listObjects()
  return objects.map((o) => ({
    objectId: o.id,
    name: o.name,
    category: o.category,
    color: o.color,
    brand: o.brand,
    model: o.model,
    embedding: o.embedding ? JSON.stringify(o.embedding) : null,
    embeddingModel: o.embeddingModel,
  }))
}

export function prettifyLabel(label: string): string {
  const cleaned = label.trim()
  if (!cleaned) return 'Item'
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export async function createObjectFromDetection(
  detectionId: string,
  opts: { name?: string; thumbnailMediaId?: string | null; confirmed?: boolean },
): Promise<LocalObject | null> {
  const detection = await getDetection(detectionId)
  if (!detection) return null

  const now = new Date().toISOString()
  const object: LocalObject = {
    id: uniqid('o'),
    name: opts.name?.trim() || prettifyLabel(detection.label),
    autoName: detection.label,
    category: detection.category,
    color: detection.color,
    brand: detection.brand,
    model: detection.model,
    description: null,
    confirmed: opts.confirmed ?? false,
    thumbnailMediaId: opts.thumbnailMediaId ?? null,
    embedding: detection.embedding,
    embeddingModel: detection.embeddingModel,
    createdAt: now,
    updatedAt: now,
  }
  await putObject(object)
  await updateDetection(detection.id, {
    objectId: object.id,
    status: 'ASSIGNED',
    matchConfidence: 1,
    matchMethod: 'user',
  })
  return object
}

/** Creates a remembered object from scratch with no photo evidence yet. */
export async function createObjectManual(name: string, category: string): Promise<LocalObject> {
  const now = new Date().toISOString()
  const object: LocalObject = {
    id: uniqid('o'),
    name: name.trim(),
    autoName: null,
    category,
    color: null,
    brand: null,
    model: null,
    description: null,
    confirmed: true,
    thumbnailMediaId: null,
    embedding: null,
    embeddingModel: null,
    createdAt: now,
    updatedAt: now,
  }
  await putObject(object)
  return object
}

/** Applies a user's answer ("it's mine" / "not mine" / name it). */
export async function confirmDetection(
  detectionId: string,
  decision: 'CONFIRM' | 'REJECT' | 'RENAME',
  customName?: string,
): Promise<{ ok: boolean; objectId?: string }> {
  const detection = await getDetection(detectionId)
  if (!detection) return { ok: false }

  if (decision === 'REJECT') {
    const previous = detection.objectId
    await updateDetection(detectionId, { status: 'REJECTED', objectId: null })
    if (previous) await recomputeObjectEmbedding(previous)
    return { ok: true }
  }

  const resolvedObjectId =
    detection.objectId ?? (await findOrCreateObjectForDetection(detection, customName))
  if (!resolvedObjectId) return { ok: false }

  const status =
    decision === 'RENAME'
      ? 'CONFIRMED'
      : decision === 'CONFIRM'
        ? 'CONFIRMED'
        : 'ASSIGNED'

  await updateDetection(detectionId, {
    objectId: resolvedObjectId,
    status,
    matchConfidence: detection.matchConfidence ?? 1,
    matchMethod: detection.matchMethod ?? 'user',
  })

  const object = await getObject(resolvedObjectId)
  if (object) {
    if (customName?.trim()) {
      await updateObject(resolvedObjectId, { name: customName.trim(), confirmed: true })
    } else if (status === 'CONFIRMED') {
      await updateObject(resolvedObjectId, { confirmed: true })
    }
  }

  await recomputeObjectEmbedding(resolvedObjectId)
  return { ok: true, objectId: resolvedObjectId }
}

async function findOrCreateObjectForDetection(
  detection: LocalDetection,
  customName?: string,
): Promise<string | null> {
  if (detection.embedding) {
    const best = rankObjectMatches(
      {
        label: detection.label,
        category: detection.category,
        color: detection.color,
        brand: detection.brand,
        model: detection.model,
        embedding: detection.embedding,
        embeddingModel: detection.embeddingModel,
      },
      await objectMatchTargets(),
    )[0]
    if (best && tierFor(best.confidence) !== 'none') return best.objectId
  }
  const created = await createObjectFromDetection(detection.id, {
    name: customName || prettifyLabel(detection.label),
    confirmed: !!customName?.trim(),
  })
  return created?.id ?? null
}

export async function renameObject(objectId: string, name: string): Promise<void> {
  await updateObject(objectId, { name: name.trim(), confirmed: true })
}

export async function deleteObjectLocal(objectId: string): Promise<void> {
  await deleteObjectEntry(objectId)
}

export async function objectSummaries(): Promise<
  Array<{
    id: string
    name: string
    category: string
    color: string | null
    brand: string | null
    model: string | null
    confirmed: boolean
    updatedAt: string
    sightingCount: number
    thumbnailMediaId: string | null
    lastDetection: { id: string; capturedAt: string; mediaId: string } | null
  }>
> {
  const objects = await listObjects()
  const detections = await Promise.all(objects.map((o) => listDetectionsForObject(o.id)))
  return objects.map((o, i) => {
    const list = detections[i].filter((d) => d.status !== 'REJECTED')
    const latest = list[0] ?? null
    return {
      id: o.id,
      name: o.name,
      category: o.category,
      color: o.color,
      brand: o.brand,
      model: o.model,
      confirmed: o.confirmed,
      updatedAt: o.updatedAt,
      sightingCount: list.length,
      thumbnailMediaId: o.thumbnailMediaId ?? latest?.mediaId ?? null,
      lastDetection: latest
        ? { id: latest.id, capturedAt: latest.capturedAt, mediaId: latest.mediaId }
        : null,
    }
  })
}

export async function memoryWithDetections(mediaId: string): Promise<{ media: LocalMedia | null; detections: LocalDetection[] }> {
  const media = (await getMedia(mediaId)) ?? null
  const detections = media ? await listDetectionsForMedia(mediaId) : []
  return {
    media,
    detections: detections.filter((d) => d.status !== 'REJECTED'),
  }
}