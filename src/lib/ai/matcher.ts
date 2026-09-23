// Object matching: decides whether a freshly detected object is likely the
// same physical item as an already-remembered object. Combines embedding
// similarity (computed once at capture) with label/category/color keyword
// agreement. Returns a ranked list plus a confidence tier.

import { MatchResult, MatchTarget, MatchTier } from './types'
import { cosineSimilarity, parseEmbedding } from './embeddings'
import { extractKeywords, cleanLabel } from './labels'

// Confidences above HIGH_AUTO_CONFIRM auto-confirm a match; between MEDIUM and
// HIGH the match is stored but the user is asked to confirm.
export const HIGH_AUTO_CONFIRM = 0.72
export const MEDIUM_REQUIRES_CONFIRM = 0.55

const WEIGHT_EMBEDDING = 0.55
const WEIGHT_KEYWORDS = 0.32
const WEIGHT_CATEGORY = 0.18
const WEIGHT_COLOR = 0.12
const WEIGHT_BRAND_MODEL = 0.14

export interface DetectionFeatures {
  label: string
  category: string
  color?: string | null
  brand?: string | null
  model?: string | null
  embedding?: number[] | null
  embeddingModel?: string | null
}

function keywordOverlap(name: string, label: string): number {
  const nameTokens = extractKeywords(cleanLabel(name))
  if (!nameTokens.length) return 0
  const labelText = cleanLabel(label).toLowerCase()
  let hits = 0
  for (const token of nameTokens) {
    if (labelText.includes(token)) hits++
  }
  return hits / nameTokens.length
}

function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  return a.toLowerCase() === b.toLowerCase()
}

/** Ranks candidate objects against a fresh detection. Empty when none match. */
export function rankObjectMatches(
  detection: DetectionFeatures,
  objects: MatchTarget[],
): MatchResult[] {
  const results: MatchResult[] = []

  for (const object of objects) {
    let score = 0
    let cosine = 0
    let usedEmbedding = false
    const details: Record<string, unknown> = {}

    const objectVec = parseEmbedding(object.embedding)
    const sameEmbeddingModel = !!object.embeddingModel && !!detection.embeddingModel && object.embeddingModel === detection.embeddingModel

    if (detection.embedding && objectVec && sameEmbeddingModel) {
      cosine = cosineSimilarity(detection.embedding, objectVec)
      score += cosine * WEIGHT_EMBEDDING
      usedEmbedding = cosine >= 0.5
      details.embedding = Number(cosine.toFixed(3))
    }

    const overlap = keywordOverlap(object.name, detection.label)
    if (overlap > 0) {
      score += overlap * WEIGHT_KEYWORDS
      details.keywordOverlap = Number(overlap.toFixed(3))
    }

    if (safeEqual(object.category, detection.category)) {
      score += WEIGHT_CATEGORY
      details.categoryMatch = true
    }

    if (safeEqual(object.color, detection.color)) {
      score += WEIGHT_COLOR
      details.colorMatch = true
    }

    if (safeEqual(object.brand, detection.brand) || safeEqual(object.model, detection.model)) {
      score += WEIGHT_BRAND_MODEL
      details.brandModelMatch = true
    }

    if (score <= 0) continue

    const method = cosine >= 0.55 && overlap > 0 ? 'hybrid' : usedEmbedding ? 'embedding' : 'keyword'
    results.push({
      objectId: object.objectId,
      confidence: Math.min(1, Number(score.toFixed(3))),
      method,
      details,
    })
  }

  results.sort((a, b) => b.confidence - a.confidence)
  return results
}

export function tierFor(confidence: number): MatchTier {
  if (confidence >= HIGH_AUTO_CONFIRM) return 'high'
  if (confidence >= MEDIUM_REQUIRES_CONFIRM) return 'medium'
  return 'none'
}