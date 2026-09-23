// Natural-language search over the user's stored memories.
//
// Important privacy/performance property: a search ONLY embeds the short query
// and scores candidates using vectors that were computed once at capture time.
// Photos are never re-sent to any model during a search.

import type { PrismaClient } from '@prisma/client'
import { parseEmbedding, cosineSimilarity, embedText, currentEmbeddingModel } from './ai/embeddings'
import { extractKeywords, cleanLabel, mapLabelToCategory, extractColor } from './ai/labels'
import { confidenceLevel } from './wording'
import { mediaUrl } from './media-url'

export interface ParsedQuery {
  raw: string
  tokens: string[]
  color?: string
  category?: string
}

export interface LastSightingResult {
  kind: 'object' | 'detection'
  id: string
  displayName: string
  category: string
  color?: string | null
  thumbnailUrl?: string | null
  matchScore: number
  confidenceLevel: 'high' | 'medium' | 'low'
  sightingCount: number
  lastSighting: LastSighting | null
}

export interface LastSighting {
  detectionId: string
  mediaId: string
  thumbnailUrl?: string | null
  mediaUrl?: string | null
  capturedAt: string
  placeName?: string | null
  boundingBoxJson?: string | null
}

export function parseQuery(raw: string): ParsedQuery {
  const tokens = extractKeywords(raw)
  const color = extractColor(raw)
  const category = mapLabelToCategory(raw)
  return { raw, tokens, color, category: category === 'other' ? undefined : category }
}

function tokenOverlap(targetText: string, tokens: string[]): number {
  if (!tokens.length) return 0
  const text = targetText.toLowerCase()
  let hits = 0
  for (const token of tokens) {
    if (text.includes(token)) hits++
  }
  const exact = tokens.filter((t) => cleanLabel(targetText).toLowerCase() === t).length
  return hits / tokens.length + exact
}

export async function findLastSightings(
  db: PrismaClient,
  userId: string,
  rawQuery: string,
  opts: { limit?: number } = {},
): Promise<LastSightingResult[]> {
  const query = parseQuery(rawQuery)
  if (query.tokens.length === 0 && !query.color) return []

  const limit = Math.min(opts.limit ?? 20, 50)

  // One embedding call per search — for the query text only.
  const queryEmbed = await embedText(rawQuery).catch(() => ({ vector: [], model: '' }))
  const queryVec = queryEmbed.model === currentEmbeddingModel() ? queryEmbed.vector : []

  const [objects, unlinkedDetections] = await Promise.all([
    db.object.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        category: true,
        color: true,
        brand: true,
        model: true,
        embedding: true,
        embeddingModel: true,
        thumbnailUrl: true,
        _count: { select: { detections: { where: { status: { not: 'REJECTED' } } } } },
        detections: {
          where: { status: { not: 'REJECTED' } },
          orderBy: { capturedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            mediaId: true,
            capturedAt: true,
            confidence: true,
            matchConfidence: true,
            boundingBoxJson: true,
            media: { select: { thumbnailKey: true, storeKey: true, placeName: true } },
          },
        },
      },
    }),
    db.detection.findMany({
      where: { userId, objectId: null, status: 'UNCONFIRMED' },
      select: {
        id: true,
        label: true,
        category: true,
        color: true,
        brand: true,
        model: true,
        embedding: true,
        embeddingModel: true,
        matchConfidence: true,
        boundingBoxJson: true,
        capturedAt: true,
        media: { select: { thumbnailKey: true, storeKey: true, id: true } },
      },
      orderBy: { capturedAt: 'desc' },
      take: 200,
    }),
  ])

  const results: LastSightingResult[] = []

  for (const object of objects) {
    const overlap = tokenOverlap(`${object.name} ${object.color ?? ''} ${object.brand ?? ''} ${object.model ?? ''} ${object.category}`, query.tokens)
    let cosine = 0
    const objVec = parseEmbedding(object.embedding)
    if (objVec && queryVec.length && object.embeddingModel === queryEmbed.model) {
      cosine = cosineSimilarity(objVec, queryVec)
    }

    const colorBoost = object.color && query.color && object.color === query.color ? 0.15 : 0
    const categoryBoost = query.category && object.category === query.category ? 0.1 : 0

    const score = overlap * 0.55 + cosine * 0.4 + colorBoost + categoryBoost
    if (score < 0.15) continue

    const latest = object.detections[0] ?? null
    results.push({
      kind: 'object',
      id: object.id,
      displayName: object.name,
      category: object.category,
      color: object.color,
      thumbnailUrl: mediaUrl(object.thumbnailUrl),
      matchScore: Number(score.toFixed(3)),
      confidenceLevel: confidenceLevel(latest?.matchConfidence ?? 1),
      sightingCount: object._count.detections,
      lastSighting: latest
        ? {
            detectionId: latest.id,
            mediaId: latest.mediaId,
            thumbnailUrl: mediaUrl(latest.media.thumbnailKey),
            mediaUrl: mediaUrl(latest.media.storeKey),
            capturedAt: latest.capturedAt.toISOString(),
            placeName: latest.media.placeName,
            boundingBoxJson: latest.boundingBoxJson,
          }
        : null,
    })
  }

  for (const det of unlinkedDetections) {
    const overlap = tokenOverlap(`${det.label} ${det.color ?? ''} ${det.brand ?? ''} ${det.model ?? ''} ${det.category}`, query.tokens)
    let cosine = 0
    const detVec = parseEmbedding(det.embedding)
    if (detVec && queryVec.length && det.embeddingModel === queryEmbed.model) {
      cosine = cosineSimilarity(detVec, queryVec)
    }
    const colorBoost = det.color && query.color && det.color === query.color ? 0.15 : 0
    const categoryBoost = query.category && det.category === query.category ? 0.1 : 0
    const score = overlap * 0.55 + cosine * 0.4 + colorBoost + categoryBoost
    if (score < 0.2) continue

    results.push({
      kind: 'detection',
      id: det.id,
      displayName: cleanLabel(det.label),
      category: det.category,
      color: det.color,
      thumbnailUrl: mediaUrl(det.media.thumbnailKey),
      matchScore: Number(score.toFixed(3)),
      confidenceLevel: 'medium',
      sightingCount: 1,
      lastSighting: {
        detectionId: det.id,
        mediaId: det.media.id,
        thumbnailUrl: mediaUrl(det.media.thumbnailKey),
        mediaUrl: mediaUrl(det.media.storeKey),
        capturedAt: det.capturedAt.toISOString(),
        placeName: null,
        boundingBoxJson: det.boundingBoxJson,
      },
    })
  }

  results.sort((a, b) => b.matchScore - a.matchScore)
  return results.slice(0, limit)
}

/**
 * Chronological history of sightings for one object, most recent first.
 */
export async function objectHistory(
  db: PrismaClient,
  userId: string,
  objectId: string,
  opts: { limit?: number } = {},
): Promise<LastSighting[]> {
  const object = await db.object.findFirst({ where: { id: objectId, userId } })
  if (!object) return []

  const detections = await db.detection.findMany({
    where: { objectId: object.id, status: { not: 'REJECTED' } },
    include: {
      media: { select: { id: true, thumbnailKey: true, storeKey: true, placeName: true } },
    },
    orderBy: { capturedAt: 'desc' },
    take: opts.limit ?? 100,
  })

  return detections.map((d) => ({
    detectionId: d.id,
    mediaId: d.mediaId,
    thumbnailUrl: mediaUrl(d.media.thumbnailKey),
    mediaUrl: mediaUrl(d.media.storeKey),
    capturedAt: d.capturedAt.toISOString(),
    placeName: d.media.placeName,
    boundingBoxJson: d.boundingBoxJson,
  }))
}