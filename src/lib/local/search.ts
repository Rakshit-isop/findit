// Natural-language search that runs entirely on the phone against IndexedDB.
// Mirrors the scoring of the old server-side search, with lite embeddings.

import { liteVector, EMBEDDING_MODEL_LITE, cosineSimilarity } from '../ai/embeddings'
import { extractKeywords, cleanLabel, mapLabelToCategory, extractColor } from '../ai/labels'
import { confidenceLevel } from '../wording'
import type { LocalLastSighting, LocalSearchResult } from './types'
import { listObjects, listDetectionsForObject, listUnlinkedDetections, getObject, getMedia, listMedia } from './db'

export interface ParsedQuery {
  raw: string
  tokens: string[]
  color?: string
  category?: string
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

function embedQuery(text: string): number[] {
  return liteVector(text)
}

/**
 * Ranks remembered objects and unconfirmed candidate detections against a
 * plain-language query, newest sightings first. Photos are never reprocessed.
 */
export async function localSearch(rawQuery: string, opts: { limit?: number } = {}): Promise<LocalSearchResult[]> {
  const query = parseQuery(rawQuery)
  if (query.tokens.length === 0 && !query.color) return []

  const limit = Math.min(opts.limit ?? 20, 50)
  const queryVec = embedQuery(rawQuery)
  const results: LocalSearchResult[] = []

  const objects = await listObjects()
  for (const object of objects) {
    const detections = (await listDetectionsForObject(object.id)).filter((d) => d.status !== 'REJECTED')
    const latest = detections[0] ?? null
    let latestMedia: { placeName: string | null; id: string } | null = null
    if (latest) latestMedia = await getMedia(latest.mediaId).then((m) => (m ? { placeName: m.placeName, id: m.id } : null))

    const overlap = tokenOverlap(
      `${object.name} ${object.color ?? ''} ${object.brand ?? ''} ${object.model ?? ''} ${object.category}`,
      query.tokens,
    )
    let cosine = 0
    if (object.embedding && object.embeddingModel === EMBEDDING_MODEL_LITE) {
      cosine = cosineSimilarity(object.embedding, queryVec)
    }
    const colorBoost = object.color && query.color && object.color === query.color ? 0.15 : 0
    const categoryBoost = query.category && object.category === query.category ? 0.1 : 0
    const score = overlap * 0.55 + cosine * 0.4 + colorBoost + categoryBoost
    if (score < 0.15) continue

    results.push({
      kind: 'object',
      id: object.id,
      displayName: object.name,
      category: object.category,
      color: object.color,
      thumbnailMediaId: object.thumbnailMediaId ?? latest?.mediaId ?? null,
      matchScore: Number(score.toFixed(3)),
      confidenceLevel: confidenceLevel(latest?.matchConfidence ?? 1),
      sightingCount: detections.length,
      lastSighting: latest
        ? {
            detectionId: latest.id,
            mediaId: latest.mediaId,
            thumbnailMediaId: latest.mediaId,
            capturedAt: latest.capturedAt,
            placeName: latestMedia?.placeName ?? null,
            boundingBoxJson: latest.boundingBoxJson,
          }
        : null,
    })
  }

  const unlinked = await listUnlinkedDetections()
  for (const det of unlinked) {
    const overlap = tokenOverlap(
      `${det.label} ${det.color ?? ''} ${det.brand ?? ''} ${det.model ?? ''} ${det.category}`,
      query.tokens,
    )
    let cosine = 0
    if (det.embedding && det.embeddingModel === EMBEDDING_MODEL_LITE) {
      cosine = cosineSimilarity(det.embedding, queryVec)
    }
    const colorBoost = det.color && query.color && det.color === query.color ? 0.15 : 0
    const categoryBoost = query.category && det.category === query.category ? 0.1 : 0
    const score = overlap * 0.55 + cosine * 0.4 + colorBoost + categoryBoost
    if (score < 0.2) continue

    const media = await getMedia(det.mediaId)
    results.push({
      kind: 'detection',
      id: det.id,
      displayName: cleanLabel(det.label),
      category: det.category,
      color: det.color,
      thumbnailMediaId: det.mediaId,
      matchScore: Number(score.toFixed(3)),
      confidenceLevel: 'medium',
      sightingCount: 1,
      lastSighting: {
        detectionId: det.id,
        mediaId: det.mediaId,
        thumbnailMediaId: det.mediaId,
        capturedAt: det.capturedAt,
        placeName: media?.placeName ?? null,
        boundingBoxJson: det.boundingBoxJson,
      },
    })
  }

  results.sort((a, b) => b.matchScore - a.matchScore)
  return results.slice(0, limit)
}

/** Chronological history of sightings for one object, most recent first. */
export async function objectHistoryLocal(objectId: string): Promise<LocalLastSighting[]> {
  const object = await getObject(objectId)
  if (!object) return []
  const detections = (await listDetectionsForObject(objectId)).filter((d) => d.status !== 'REJECTED')
  const history: LocalLastSighting[] = []
  for (const d of detections) {
    const media = await getMedia(d.mediaId)
    history.push({
      detectionId: d.id,
      mediaId: d.mediaId,
      thumbnailMediaId: d.mediaId,
      capturedAt: d.capturedAt,
      placeName: media?.placeName ?? null,
      boundingBoxJson: d.boundingBoxJson,
    })
  }
  return history
}

/** All recent memories for the dashboard grid. */
export async function recentMediaWithThumbs(): Promise<
  Array<{ id: string; type: 'PHOTO' | 'VIDEO'; placeName: string | null; capturedAt: string; analysisState: string }>
> {
  const all: Array<{ id: string; type: 'PHOTO' | 'VIDEO'; placeName: string | null; capturedAt: string; analysisState: string }> = []
  for (const m of await listMedia()) {
    all.push({ id: m.id, type: m.type, placeName: m.placeName, capturedAt: m.capturedAt, analysisState: m.analysisState })
    if (all.length >= 50) break
  }
  return all
}