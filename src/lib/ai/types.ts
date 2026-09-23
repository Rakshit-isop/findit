// Provider-agnostic contracts for the computer-vision + embedding layer.
// The rest of the application only speaks these types, so swapping providers
// never touches domain code.

export interface BoundingBox {
  /** All values normalized to [0, 1] relative to image dimensions. */
  x: number
  y: number
  width: number
  height: number
}

export interface DetectedObject {
  /** Human label, e.g. "black over-ear headphones". */
  label: string
  /** Canonical FindIt category (see lib/ai/labels.ts). */
  category: string
  /** Detector confidence in [0, 1]. */
  confidence: number
  /** One (or more) normalized bounding boxes for this instance. */
  boundingBoxes: BoundingBox[]
  color?: string
  brand?: string
  model?: string
  /** Extra structured attributes the provider discovered. */
  attributes: Record<string, unknown>
}

export interface AnalysisResult {
  detections: DetectedObject[]
  /** Scene-level tags, e.g. ["desk", "workspace", "indoor"]. */
  sceneTags: string[]
  /** One-line natural-language description of the scene. */
  description: string
  /** Inferred place, e.g. "desk", "living room", "car". */
  placeName?: string
  /** Identifier of the model that produced this analysis. */
  visionModel: string
  /** True when the result came from a local (on-device) detector. */
  local: boolean
}

export interface AnalyzeImageRequest {
  /** data: URL of the image to analyze (jpg/png/webp). */
  imageDataUrl: string
  mimeType: string
}

export interface VisionProvider {
  readonly id: string
  analyze(request: AnalyzeImageRequest): Promise<AnalysisResult>
}

export type ProviderKind = 'openai' | 'google' | 'local'

export class VisionProviderError extends Error {
  constructor(message: string, public readonly provider: string, public readonly raw?: unknown) {
    super(message)
    this.name = 'VisionProviderError'
  }
}

// ---- Embeddings ----

export interface EmbeddingProvider {
  readonly id: string
  readonly dim: number
  embed(texts: string[]): Promise<number[][]>
}

export class EmbeddingProviderError extends Error {
  constructor(message: string, public readonly provider: string, public readonly raw?: unknown) {
    super(message)
    this.name = 'EmbeddingProviderError'
  }
}

export interface MatchTarget {
  objectId: string
  name: string
  category: string
  color?: string | null
  brand?: string | null
  model?: string | null
  embedding?: string | null
  embeddingModel?: string | null
}

export interface MatchResult {
  objectId: string
  /** Composite confidence in [0, 1]. */
  confidence: number
  method: 'embedding' | 'keyword' | 'hybrid'
  details: Record<string, unknown>
}

export type MatchTier = 'high' | 'medium' | 'none'