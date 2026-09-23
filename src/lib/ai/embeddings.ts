// Embedding layer. Embeddings are computed ONCE at capture/match time and
// stored; searches only embed the short query and score against stored
// vectors — we never rescan photos during a search.
//
// Two providers:
//   - 'openai': text-embedding-3-small (512 dims)
//   - 'lite'  : deterministic local hashing-trick embedder (128 dims), used
//               when no API key is present or the user opts out of cloud.
//
// Selection: EMBEDDING_PROVIDER env, else 'openai' when OPENAI_API_KEY exists,
// else 'lite'. Provider is fully replaceable.

import { EmbeddingProvider, EmbeddingProviderError } from './types'

export const EMBEDDING_MODEL_LITE = 'lite-hash-128'
export const EMBEDDING_MODEL_OPENAI = 'text-embedding-3-small'

export const LITE_DIM = 128
export const OPENAI_DIM = 512

// ---- Local deterministic embedder (hashing trick with signed sums) ----

function tokenize(text: string): string[] {
  const cleaned = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')
  const words = cleaned.split(/\s+/).filter((w) => w.length > 1)
  const grams: string[] = []
  for (let i = 0; i < words.length; i++) {
    grams.push(words[i])
    if (i + 1 < words.length) grams.push(`${words[i]}_${words[i + 1]}`)
  }
  return grams
}

// Two independent stable hashes → bucket + sign.
function hash1(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function hash2(s: string): number {
  let h = 0x811c9dc5
  for (let i = s.length - 1; i >= 0; i--) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  h ^= 0x85ebca6b
  return h >>> 0
}

export function liteVector(text: string, dim = LITE_DIM): number[] {
  const vec = new Array<number>(dim).fill(0)
  for (const gram of tokenize(text)) {
    const sign = hash1(gram) % 2 === 0 ? 1 : -1
    const bucket = hash2(gram) % dim
    vec[bucket] += sign
  }
  return normalize(vec)
}

export function normalize(vec: number[]): number[] {
  let sum = 0
  for (const v of vec) sum += v * v
  const norm = Math.sqrt(sum) || 1
  return vec.map((v) => v / norm)
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  if (denom === 0) return 0
  return dot / denom
}

export class LiteEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'lite'
  readonly dim = LITE_DIM

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((t) => liteVector(t))
  }
}

// ---- OpenAI embedder ----

export class OpenAiEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'openai'
  readonly dim = OPENAI_DIM

  async embed(texts: string[]): Promise<number[][]> {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new EmbeddingProviderError('OPENAI_API_KEY is not configured', 'openai')

    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
        dimensions: OPENAI_DIM,
        input: texts,
      }),
      signal: AbortSignal.timeout(30_000),
    })

    if (!response.ok) {
      throw new EmbeddingProviderError(`OpenAI embeddings ${response.status}`, 'openai', await response.text().catch(() => undefined))
    }

    const body = (await response.json()) as { data?: Array<{ embedding: number[] }> }
    const data = body.data
    if (!data || !data.length) throw new EmbeddingProviderError('No embeddings returned', 'openai', body)
    return data.map((d) => normalize(d.embedding))
  }
}

// ---- Facade ----

export interface EmbeddingResult {
  vector: number[]
  model: string
}

export function resolveEmbeddingProvider(): EmbeddingProvider {
  const mode = process.env.EMBEDDING_PROVIDER
  if (mode === 'openai') return new OpenAiEmbeddingProvider()
  if (mode === 'lite') return new LiteEmbeddingProvider()
  if (process.env.OPENAI_API_KEY) return new OpenAiEmbeddingProvider()
  return new LiteEmbeddingProvider()
}

export function currentEmbeddingModel(): string {
  const mode = process.env.EMBEDDING_PROVIDER
  if (mode === 'openai') return EMBEDDING_MODEL_OPENAI
  if (mode === 'lite') return EMBEDDING_MODEL_LITE
  return process.env.OPENAI_API_KEY ? EMBEDDING_MODEL_OPENAI : EMBEDDING_MODEL_LITE
}

/**
 * Embeds one piece of text, falling back to the lite (local) provider if the
 * configured cloud embedder fails so the pipeline never crashes on embedding
 * errors. Returns the model actually used.
 */
export async function embedText(text: string): Promise<EmbeddingResult> {
  const provider = resolveEmbeddingProvider()
  try {
    const [vector] = await provider.embed([text])
    return { vector, model: provider.id === 'openai' ? EMBEDDING_MODEL_OPENAI : EMBEDDING_MODEL_LITE }
  } catch (error) {
    if (provider.id === 'lite') {
      throw new EmbeddingProviderError('Local embedder failed', 'lite', error)
    }
    const fallback = new LiteEmbeddingProvider()
    const [vector] = await fallback.embed([text])
    return { vector, model: EMBEDDING_MODEL_LITE }
  }
}

/** Builds the descriptive text a detection is embedded from. */
export function detectionEmbeddingText(input: {
  label: string
  category: string
  color?: string | null
  brand?: string | null
  model?: string | null
  attributes?: Record<string, unknown> | string | null
}): string {
  const parts = [input.label, input.category]
  if (input.color) parts.push(input.color)
  if (input.brand) parts.push(input.brand)
  if (input.model) parts.push(input.model)
  if (input.attributes) {
    let attrs = input.attributes
    if (typeof attrs === 'string') {
      try {
        attrs = JSON.parse(attrs) as Record<string, unknown>
      } catch {
        attrs = {}
      }
    }
    for (const value of Object.values(attrs)) {
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        parts.push(String(value))
      }
    }
  }
  return parts.join(' ').toLowerCase()
}

export function parseEmbedding(json: string | null | undefined): number[] | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json) as unknown
    if (!Array.isArray(parsed)) return null
    if (parsed.some((v) => typeof v !== 'number')) return null
    return parsed as number[]
  } catch {
    return null
  }
}