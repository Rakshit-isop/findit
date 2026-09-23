import { describe, it, expect } from 'vitest'
import { rankObjectMatches, tierFor, HIGH_AUTO_CONFIRM, MEDIUM_REQUIRES_CONFIRM } from '../src/lib/ai/matcher'
import { liteVector } from '../src/lib/ai/embeddings'
import { EMBEDDING_MODEL_LITE } from '../src/lib/ai/embeddings'

const SAME_EMBEDDING = liteVector('black over-ear headphones audio black sony wh-1000xm5')
const DIFFERENT_EMBEDDING = liteVector('silver laptop audio silver apple macbook')

const headphones = {
  objectId: 'obj-1',
  name: 'My black headphones',
  category: 'audio',
  color: 'black',
  brand: 'Sony',
  model: 'WH-1000XM5',
  embedding: JSON.stringify(SAME_EMBEDDING),
  embeddingModel: EMBEDDING_MODEL_LITE,
}

describe('rankObjectMatches', () => {
  it('ranks the identical object first with high confidence', () => {
    const matches = rankObjectMatches(
      { label: 'black over-ear headphones', category: 'audio', color: 'black', brand: 'Sony', model: 'WH-1000XM5', embedding: SAME_EMBEDDING, embeddingModel: EMBEDDING_MODEL_LITE },
      [headphones],
    )
    expect(matches.length).toBe(1)
    expect(matches[0].objectId).toBe('obj-1')
    expect(matches[0].confidence).toBeGreaterThan(HIGH_AUTO_CONFIRM)
  })

  it('never suggests a match-tier link for an unrelated object', () => {
    const matches = rankObjectMatches(
      { label: 'silver laptop', category: 'laptop', color: 'silver', brand: 'Apple', model: 'MacBook', embedding: DIFFERENT_EMBEDDING, embeddingModel: EMBEDDING_MODEL_LITE },
      [headphones],
    )
    expect(tierFor(matches[0]?.confidence ?? 0)).toBe('none')
  })

  it('ranks by descending confidence', () => {
    const matches = rankObjectMatches(
      { label: 'black headphones', category: 'audio', color: 'black', embedding: SAME_EMBEDDING, embeddingModel: EMBEDDING_MODEL_LITE },
      [
        { ...headphones, objectId: 'far', name: 'white earbuds', color: 'white', embedding: JSON.stringify(DIFFERENT_EMBEDDING) },
        { ...headphones, objectId: 'near' },
      ],
    )
    expect(matches[0].objectId).toBe('near')
  })

  it('combines keywords when no embedding is comparable', () => {
    const matches = rankObjectMatches(
      { label: 'over-ear headphones', category: 'audio', color: 'black', embedding: null, embeddingModel: null },
      [headphones],
    )
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].confidence).toBeGreaterThan(0)
  })
})

describe('tierFor', () => {
  it('applies the documented thresholds', () => {
    expect(tierFor(HIGH_AUTO_CONFIRM)).toBe('high')
    expect(tierFor(0.8)).toBe('high')
    expect(tierFor(MEDIUM_REQUIRES_CONFIRM)).toBe('medium')
    expect(tierFor(0.6)).toBe('medium')
    expect(tierFor(0.3)).toBe('none')
  })
})