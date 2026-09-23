import { describe, it, expect } from 'vitest'
import {
  liteVector,
  cosineSimilarity,
  embedText,
  currentEmbeddingModel,
  parseEmbedding,
  detectionEmbeddingText,
  EMBEDDING_MODEL_LITE,
  LITE_DIM,
} from '../src/lib/ai/embeddings'

describe('liteVector + cosineSimilarity', () => {
  it('returns normalized vectors of the expected dimension', () => {
    const v = liteVector('black headphones')
    expect(v).toHaveLength(LITE_DIM)
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0))
    expect(norm).toBeGreaterThan(0.999)
    expect(norm).toBeLessThan(1.001)
  })

  it('gives identical vectors for identical text', () => {
    expect(liteVector('my black headphones')).toEqual(liteVector('my black headphones'))
  })

  it('reports cosine 1 for identical, -1 for negated vectors', () => {
    const a = liteVector('headphones')
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 5)
    const v = liteVector('silver laptop')
    const negated = v.map((n) => -n)
    expect(cosineSimilarity(v, negated)).toBeCloseTo(-1, 5)
  })

  it('returns 0 for mismatched dimensions', () => {
    expect(cosineSimilarity([1, 0], [1, 0, 0])).toBe(0)
  })
})

describe('embedText facade', () => {
  it('uses the lite provider and model by default in tests', async () => {
    const result = await embedText('where are my headphones')
    expect(result.model).toBe(EMBEDDING_MODEL_LITE)
    expect(result.vector).toHaveLength(LITE_DIM)
    expect(currentEmbeddingModel()).toBe(EMBEDDING_MODEL_LITE)
  })

  it('is deterministic', async () => {
    const a = await embedText('silver laptop')
    const b = await embedText('silver laptop')
    expect(a.vector).toEqual(b.vector)
  })
})

describe('parseEmbedding', () => {
  it('parses valid JSON arrays only', () => {
    expect(parseEmbedding('[1,2,3]')).toEqual([1, 2, 3])
    expect(parseEmbedding('{"a":1}')).toBeNull()
    expect(parseEmbedding('[1,"x"]')).toBeNull()
    expect(parseEmbedding(null)).toBeNull()
    expect(parseEmbedding('not json')).toBeNull()
  })
})

describe('detectionEmbeddingText', () => {
  it('includes label, category, color, brand, model', () => {
    const text = detectionEmbeddingText({ label: 'headphones', category: 'audio', color: 'black', brand: 'Sony', model: 'WH-1000XM5' })
    for (const part of ['headphones', 'audio', 'black', 'sony', 'wh-1000xm5']) {
      expect(text).toContain(part)
    }
  })
})