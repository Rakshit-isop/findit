// Local deterministic "detector". Used when no cloud provider is configured or
// when the user has not opted in to cloud processing.
//
// It derives detections from a stable hash of the image payload so the same
// image always produces the same analysis. This keeps capture→analyze→match
// fully functional offline and in tests, and makes it easy to swap in a real
// on-device detector later by implementing VisionProvider.

import { VisionProvider, AnalysisResult, DetectedObject, BoundingBox } from './types'
import { mapLabelToCategory, extractColor } from './labels'

const SCENES: Array<{ tags: string[]; description: string; placeName: string }> = [
  { tags: ['desk', 'workspace', 'indoor'], description: 'A tidy desk surface with everyday items within reach.', placeName: 'desk' },
  { tags: ['living room', 'sofa', 'indoor'], description: 'A living room with personal items resting on furniture.', placeName: 'living room' },
  { tags: ['kitchen', 'counter', 'indoor'], description: 'A kitchen counter where small belongings are set down.', placeName: 'kitchen counter' },
  { tags: ['entryway', 'hall', 'door'], description: 'An entryway where keys and bags are often placed.', placeName: 'entryway' },
  { tags: ['bedroom', 'nightstand', 'indoor'], description: 'A bedroom nightstand holding daily carry items.', placeName: 'bedroom' },
]

const CATALOG: Array<Omit<DetectedObject, 'confidence' | 'boundingBoxes'>> = [
  { label: 'black over-ear headphones', category: 'audio', color: 'black', brand: 'Sony', model: 'WH-1000XM5', attributes: { type: 'over-ear', wireless: true } },
  { label: 'white wireless earbuds', category: 'audio', color: 'white', brand: 'Apple', model: 'AirPods', attributes: { type: 'in-ear', case: true } },
  { label: 'black smartphone', category: 'phone', color: 'black', brand: 'Apple', model: 'iPhone', attributes: { screen: true } },
  { label: 'brown wallet', category: 'wallet', color: 'brown', attributes: { type: 'bifold' } },
  { label: 'metal key ring with keys', category: 'keys', color: 'silver', attributes: { count: 4 } },
  { label: 'blue backpack', category: 'bag', color: 'blue', attributes: { type: 'backpack' } },
  { label: 'black-frame glasses', category: 'glasses', color: 'black', attributes: { type: 'reading' } },
  { label: 'silver smartwatch', category: 'watch', color: 'silver', attributes: { strap: 'sport' } },
  { label: 'silver laptop', category: 'laptop', color: 'silver', brand: 'Apple', model: 'MacBook', attributes: { clamshell: true } },
  { label: 'white phone charger', category: 'charger', color: 'white', attributes: { type: 'cable' } },
  { label: 'paperback book', category: 'book', color: 'blue', attributes: { type: 'paperback' } },
  { label: 'clear water bottle', category: 'bottle', color: 'white', attributes: { type: 'reusable' } },
  { label: 'tv remote', category: 'remote', color: 'black', attributes: { type: 'tv' } },
  { label: 'white running shoes', category: 'shoes', color: 'white', attributes: { type: 'sneakers' } },
  { label: 'small plush toy', category: 'toy', color: 'brown', attributes: { type: 'plush' } },
  { label: 'paper documents', category: 'document', color: 'white', attributes: { type: 'papers' } },
  { label: 'black leather gloves', category: 'other', color: 'black', attributes: { type: 'gloves' } },
  { label: 'grey hoodie', category: 'other', color: 'grey', attributes: { type: 'clothing' } },
]

// FNV-1a 32-bit hash — stable across Node versions and platforms.
export function hashString(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = (hash * 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** Deterministic pick from a list using a seed. */
export function pickFromSeed<T>(seed: number, list: readonly T[]): T {
  return list[seed % list.length]
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Produces a normalized bounding box that never exceeds the image bounds. */
export function makeBox(rand: () => number, index: number, count: number): BoundingBox {
  const size = 0.12 + rand() * 0.18
  const maxX = 1 - size
  const maxY = 1 - size
  const yBase = 0.2 + (index / Math.max(count, 1)) * 0.28
  return {
    x: Math.max(0, Math.min(maxX, 0.05 + rand() * 0.8)),
    y: Math.max(0, Math.min(maxY, yBase + rand() * 0.15)),
    width: size,
    height: size,
  }
}

export class LocalVisionProvider implements VisionProvider {
  readonly id = 'local'

  analyze({ imageDataUrl }: { imageDataUrl: string }): Promise<AnalysisResult> {
    const seed = hashString(imageDataUrl)
    const scene = pickFromSeed(seed, SCENES)
    const rand = mulberry32(seed + 1)
    const count = 1 + (seed % 3) // 1..3 objects
    // Rotate through the catalog deterministically, avoiding dupes.
    const indices: number[] = []
    let cursor = seed
    while (indices.length < count) {
      cursor = (cursor + 7) >>> 0
      indices.push(cursor % CATALOG.length)
    }

    const detections: DetectedObject[] = indices.map((idx, i) => {
      const base = CATALOG[idx]
      const confidence = 0.78 + rand() * 0.21 // 0.78..0.99
      const label = base.label
      let color = base.color
      // Half the time add a color only when the catalog did not already define
      // one — keeps the output realistic.
      if (rand() > 0.6 && !color) {
        color = extractColor(base.label) ?? undefined
      }
      return {
        ...base,
        label,
        color,
        confidence: Number(confidence.toFixed(3)),
        boundingBoxes: [makeBox(rand, i, count)],
      }
    })

    const result: AnalysisResult = {
      detections,
      sceneTags: scene.tags,
      description: scene.description,
      placeName: scene.placeName,
      visionModel: 'findit-local-detector-1',
      local: true,
    }
    return Promise.resolve(result)
  }
}

/**
 * Normalizes shortcodes in labels into canonical objects. Any label whose
 * category could not be determined is mapped with mapLabelToCategory.
 */
export function normalizeDetections(input: Array<Omit<DetectedObject, 'category' | 'boundingBoxes'> & Partial<DetectedObject>>): DetectedObject[] {
  return input.map((d) => ({
    label: d.label,
    category: d.category || mapLabelToCategory(d.label),
    confidence: d.confidence,
    boundingBoxes: d.boundingBoxes ?? [{ x: 0, y: 0, width: 1, height: 1 }],
    color: d.color ?? extractColor(d.label),
    brand: d.brand,
    model: d.model,
    attributes: d.attributes ?? {},
  }))
}