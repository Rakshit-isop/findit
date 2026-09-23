// Capture → analyze → remember pipeline. Encapsulates everything that happens
// when new media arrives: persistence metadata, scene analysis, detection
// embedding, object matching and notifications.
//
// All queries are scoped by `userId` — never accept a bare id.

import type { PrismaClient } from '@prisma/client'
import {
  ANALYSIS_PENDING,
  ANALYSIS_PROCESSING,
  ANALYSIS_COMPLETED,
  ANALYSIS_FAILED,
  ANALYSIS_SKIPPED,
  DETECTION_UNCONFIRMED,
  DETECTION_CONFIRMED,
  DETECTION_ASSIGNED,
  CONFIRM_REJECT,
  CONFIRM_RENAME,
  CONFIRM_ASSIGN,
  MEDIA_TYPE_PHOTO,
} from './constants'
import { analyzeImage, embedText, detectionEmbeddingText, rankObjectMatches, tierFor } from './ai'
import { readStored } from './storage'
import { logError, logWarn, logInfo } from './logger'

export interface AnalysisMediaInput {
  userId: string
  type: string
  fileName: string
  storeKey: string
  mimeType: string
  sizeBytes: number
  thumbnailKey?: string | null
  capturedAt?: Date
  caption?: string | null
  latitude?: number | null
  longitude?: number | null
  placeName?: string | null
  locationId?: string | null
  width?: number | null
  height?: number | null
  durationMs?: number | null
}

export async function createMedia(db: PrismaClient, input: AnalysisMediaInput) {
  await ensureSettings(db, input.userId)
  return db.media.create({
    data: {
      userId: input.userId,
      type: input.type,
      fileName: input.fileName,
      storeKey: input.storeKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      thumbnailKey: input.thumbnailKey,
      caption: input.caption,
      latitude: input.latitude,
      longitude: input.longitude,
      placeName: input.placeName,
      locationId: input.locationId,
      width: input.width,
      height: input.height,
      durationMs: input.durationMs,
      capturedAt: input.capturedAt ?? new Date(),
      analysisState: ANALYSIS_PENDING,
    },
  })
}

export async function ensureSettings(db: PrismaClient, userId: string) {
  const existing = await db.settings.findUnique({ where: { userId } })
  if (existing) return existing
  return db.settings.create({ data: { userId } })
}

function toDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString('base64')}`
}

const MAX_DETECTIONS_STORED = 12

/**
 * Runs the full analysis pipeline for a stored media item. Safe to call
 * multiple times (idempotent — resets prior detections).
 */
export async function processMedia(db: PrismaClient, mediaId: string): Promise<void> {
  const media = await db.media.findUnique({ where: { id: mediaId } })
  if (!media) return

  const settings = await ensureSettings(db, media.userId)

  await db.media.update({ where: { id: media.id }, data: { analysisState: ANALYSIS_PROCESSING } })

  // For photos we analyze the original; for videos we analyze the poster
  // frame so we never stream video to a cloud model.
  const sourceKey = media.type === MEDIA_TYPE_PHOTO ? media.storeKey : media.thumbnailKey
  if (!settings.autoAnalysis || !sourceKey) {
    await db.media.update({
      where: { id: media.id },
      data: { analysisState: ANALYSIS_SKIPPED, analysisAt: new Date() },
    })
    return
  }

  try {
    const buffer = await readStored(sourceKey)
    const analysis = await analyzeImage(
      { imageDataUrl: toDataUrl(buffer, media.mimeType), mimeType: media.mimeType },
      { allowCloud: settings.cloudProcessingEnabled },
    )

    // Reset prior detections for this media (idempotent reprocessing).
    await db.confirmation.deleteMany({ where: { detection: { mediaId: media.id } } })
    await db.detection.deleteMany({ where: { mediaId: media.id } })

    // Scene-level memory (used by search without ever reprocessing media).
    const sceneText = [analysis.description, ...analysis.sceneTags].join(' ').trim()
    let sceneEmbedding: string | null = null
    try {
      const embedded = sceneText ? await embedText(sceneText) : null
      sceneEmbedding = embedded ? JSON.stringify(embedded.vector) : null
    } catch (error) {
      logWarn('processMedia', `scene embedding failed for ${media.id}`, { error: String(error) })
    }

    const placeName = analysis.placeName?.trim() || media.placeName || null

    await db.media.update({
      where: { id: media.id },
      data: {
        analysisState: ANALYSIS_COMPLETED,
        analysisAt: new Date(),
        analysisError: null,
        sceneTagsJson: JSON.stringify(analysis.sceneTags),
        sceneEmbedding,
        description: analysis.description || media.caption || null,
        placeName,
        visionModel: analysis.visionModel,
      },
    })

    const detections = analysis.detections.slice(0, MAX_DETECTIONS_STORED)
    if (detections.length === 0) return

    const existingObjects = settings.autoMatch
      ? (
          await db.object.findMany({
            where: { userId: media.userId },
            select: {
              id: true,
              name: true,
              category: true,
              color: true,
              brand: true,
              model: true,
              embedding: true,
              embeddingModel: true,
            },
          })
        ).map((o) => ({ ...o, objectId: o.id }))
      : []

    for (const detection of detections) {
      const embeddingResult = await embedText(
        detectionEmbeddingText({
          label: detection.label,
          category: detection.category,
          color: detection.color,
          brand: detection.brand,
          model: detection.model,
          attributes: detection.attributes,
        }),
      )

      const created = await db.detection.create({
        data: {
          userId: media.userId,
          mediaId: media.id,
          label: detection.label,
          category: detection.category,
          confidence: detection.confidence,
          boundingBoxJson: detection.boundingBoxes.length
            ? JSON.stringify(detection.boundingBoxes[detection.boundingBoxes.length - 1])
            : null,
          color: detection.color,
          brand: detection.brand,
          model: detection.model,
          featuresJson: JSON.stringify(detection.attributes),
          embedding: JSON.stringify(embeddingResult.vector),
          embeddingModel: embeddingResult.model,
          status: DETECTION_UNCONFIRMED,
          capturedAt: media.capturedAt,
        },
      })

      if (!settings.autoMatch) continue

      const featureInput = {
        label: detection.label,
        category: detection.category,
        color: detection.color,
        brand: detection.brand,
        model: detection.model,
        embedding: embeddingResult.vector,
        embeddingModel: embeddingResult.model,
      }
      const matches = rankObjectMatches(featureInput, existingObjects as never[] as Parameters<typeof rankObjectMatches>[1])
      const best = matches[0]
      if (!best) continue

      const tier = tierFor(best.confidence)
      if (tier === 'high') {
        await linkDetection(db, created.id, best.objectId, {
          status: DETECTION_CONFIRMED,
          matchConfidence: best.confidence,
          matchMethod: best.method,
        })
        logInfo('processMedia', `auto-confirmed match`, { detectionId: created.id, objectId: best.objectId, confidence: best.confidence, method: best.method })
      } else if (tier === 'medium') {
        await linkDetection(db, created.id, best.objectId, {
          status: DETECTION_UNCONFIRMED,
          matchConfidence: best.confidence,
          matchMethod: best.method,
        })
        const object = await db.object.findUnique({ where: { id: best.objectId } })
        if (object && settings.notificationsEnabled) {
          await db.notification.create({
            data: {
              userId: media.userId,
              type: 'OBJECT_MATCH',
              title: `Is this your ${object.name}?`,
              body: `We found a possible match in a ${formatWhen(media.capturedAt)} capture.`,
              dataJson: JSON.stringify({ detectionId: created.id, objectId: best.objectId }),
            },
          })
        }
      }
      // tier 'none': leave as a new unconfirmed candidate.
    }
  } catch (error) {
    logError('processMedia', error, { mediaId: media.id })
    await db.media.update({
      where: { id: media.id },
      data: { analysisState: ANALYSIS_FAILED, analysisError: error instanceof Error ? error.message : String(error) },
    })
  }
}

function formatWhen(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

interface LinkOptions {
  status: string
  matchConfidence: number
  matchMethod: string
}

async function linkDetection(db: PrismaClient, detectionId: string, objectId: string, options: LinkOptions) {
  await db.detection.update({
    where: { id: detectionId },
    data: {
      objectId,
      status: options.status,
      matchConfidence: options.matchConfidence,
      matchMethod: options.matchMethod,
    },
  })
  await recomputeObjectEmbedding(db, objectId)
}

/** Creates a remembered object and links a detection to it. */
export async function createObjectFromDetection(
  db: PrismaClient,
  detectionId: string,
  opts: { name?: string; thumbnailUrl?: string | null; confirmed?: boolean },
) {
  const detection = await db.detection.findUnique({ where: { id: detectionId } })
  if (!detection) return null

  const baseName = opts.name?.trim() || prettifyLabel(detection.label)
  const object = await db.object.create({
    data: {
      userId: detection.userId,
      name: baseName,
      autoName: detection.label,
      category: detection.category,
      color: detection.color,
      brand: detection.brand,
      model: detection.model,
      thumbnailUrl: opts.thumbnailUrl ?? null,
      confirmed: opts.confirmed ?? false,
      embedding: detection.embedding,
      embeddingModel: detection.embeddingModel,
    },
  })

  await db.detection.update({
    where: { id: detection.id },
    data: { objectId: object.id, status: DETECTION_ASSIGNED, matchConfidence: 1, matchMethod: 'user' },
  })

  await db.confirmation.create({
    data: {
      userId: detection.userId,
      detectionId: detection.id,
      objectId: object.id,
      decision: CONFIRM_ASSIGN,
      note: null,
    },
  })

  return object
}

export function prettifyLabel(label: string): string {
  const cleaned = label.trim()
  if (!cleaned) return 'Item'
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

/**
 * Applies a user confirmation ("this is my item" / "not my item" / rename)
 * to a detection. Handles both linked and unlinked detections.
 */
export async function confirmDetection(
  db: PrismaClient,
  userId: string,
  detectionId: string,
  input: { decision: string; customName?: string },
): Promise<{ ok: boolean; objectId?: string }> {
  const detection = await db.detection.findFirst({ where: { id: detectionId, userId } })
  if (!detection) return { ok: false }

  const { decision, customName } = input

  if (decision === CONFIRM_REJECT) {
    await db.detection.update({
      where: { id: detection.id },
      data: { status: DETECTION_REJECTED_STATUS, objectId: null },
    })
    if (detection.objectId) {
      await db.confirmation.upsert({
        where: { detectionId: detection.id },
        create: { userId, detectionId: detection.id, objectId: detection.objectId, decision },
        update: { decision, note: customName ?? null },
      })
      await recomputeObjectEmbedding(db, detection.objectId)
    }
    return { ok: true }
  }

  // CONFIRM / RENAME / ASSIGN all link the detection to an object.
  const objectId = detection.objectId ?? (await findOrCreateObjectForDetection(db, detection, customName))
  if (!objectId) return { ok: false }

  const status = decision === CONFIRM_RENAME ? DETECTION_CONFIRMED : decision === CONFIRM_ASSIGN ? DETECTION_ASSIGNED : DETECTION_CONFIRMED

  await db.detection.update({
    where: { id: detection.id },
    data: { objectId, status, matchConfidence: detection.matchConfidence ?? 1, matchMethod: detection.matchMethod ?? 'user' },
  })

  await db.confirmation.upsert({
    where: { detectionId: detection.id },
    create: { userId, detectionId: detection.id, objectId, decision, note: customName ?? null },
    update: { decision, note: customName ?? null },
  })

  if (customName?.trim()) {
    await db.object.update({ where: { id: objectId }, data: { name: customName.trim(), confirmed: true } })
  } else if (status === DETECTION_CONFIRMED) {
    await db.object.update({ where: { id: objectId }, data: { confirmed: true } })
  }

  await recomputeObjectEmbedding(db, objectId)

  // Mark related pending notifications as handled (no pokes after answering).
  await db.notification.updateMany({
    where: { dataJson: { contains: detection.id } },
    data: { read: true },
  })

  return { ok: true, objectId }
}

const DETECTION_REJECTED_STATUS = 'REJECTED'

async function findOrCreateObjectForDetection(
  db: PrismaClient,
  detection: { id: string; userId: string; label: string; category: string; color: string | null; brand: string | null; model: string | null; embedding: string | null; embeddingModel: string | null },
  customName?: string,
): Promise<string> {
  if (detection.embedding) {
    const objects = (
      await db.object.findMany({
        where: { userId: detection.userId },
        select: { id: true, name: true, category: true, color: true, brand: true, model: true, embedding: true, embeddingModel: true },
      })
    ).map((o) => ({ ...o, objectId: o.id }))
    const matches = rankObjectMatches(
      {
        label: detection.label,
        category: detection.category,
        color: detection.color,
        brand: detection.brand,
        model: detection.model,
        embedding: JSON.parse(detection.embedding) as number[],
        embeddingModel: detection.embeddingModel,
      },
      objects as never[] as Parameters<typeof rankObjectMatches>[1],
    )
    const best = matches[0]
    if (best && tierFor(best.confidence) !== 'none') {
      return best.objectId
    }
  }
  const created = await createObjectFromDetection(db, detection.id, {
    name: customName || prettifyLabel(detection.label),
    confirmed: !!customName?.trim(),
  })
  return created?.id ?? ''
}

/** Aggregates the embeddings of a user's confirmed sightings into one vector. */
export async function recomputeObjectEmbedding(db: PrismaClient, objectId: string): Promise<void> {
  const detections = await db.detection.findMany({
    where: { objectId, status: { in: [DETECTION_CONFIRMED, DETECTION_ASSIGNED] } },
    select: { embedding: true, embeddingModel: true },
  })
  const vectors = detections
    .map((d) => ({ vec: safeParseArray(d.embedding), model: d.embeddingModel }))
    .filter((e): e is { vec: number[]; model: string } => !!e.vec && !!e.model)

  if (!vectors.length) {
    await db.object.update({ where: { id: objectId }, data: { embedding: null, embeddingModel: null } })
    return
  }

  const modelCounts = new Map<string, number>()
  for (const v of vectors) modelCounts.set(v.model, (modelCounts.get(v.model) ?? 0) + 1)
  const dominantModel = [...modelCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? vectors[0].model

  const sameModel = vectors.filter((v) => v.model === dominantModel)
  const dim = sameModel[0].vec.length
  const sum = new Array<number>(dim).fill(0)
  for (const { vec } of sameModel) {
    for (let i = 0; i < dim; i++) sum[i] += vec[i]
  }
  let norm = 0
  for (const v of sum) norm += v * v
  norm = Math.sqrt(norm) || 1
  const normalized = sum.map((v) => v / norm)

  await db.object.update({
    where: { id: objectId },
    data: { embedding: JSON.stringify(normalized), embeddingModel: dominantModel, confirmed: detections.length > 0 },
  })
}

function safeParseArray(json: string | null): number[] | null {
  if (!json) return null
  try {
    const arr = JSON.parse(json) as unknown
    if (Array.isArray(arr) && arr.every((v) => typeof v === 'number')) return arr as number[]
  } catch {
    return null
  }
  return null
}