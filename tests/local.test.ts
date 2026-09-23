import { describe, it, expect } from 'vitest'
import { LocalVisionProvider, normalizeDetections } from '../src/lib/ai/local'

const provider = new LocalVisionProvider()

describe('LocalVisionProvider', () => {
  it('is deterministic: same image, same analysis', async () => {
    const a = await provider.analyze({ imageDataUrl: 'data:image/jpeg;base64,AAAA' })
    const b = await provider.analyze({ imageDataUrl: 'data:image/jpeg;base64,AAAA' })
    expect(a).toEqual(b)
  })

  it('produces 1..3 well-formed detections with valid boxes', async () => {
    const result = await provider.analyze({ imageDataUrl: 'xyz' })
    expect(result.detections.length).toBeGreaterThanOrEqual(1)
    expect(result.detections.length).toBeLessThanOrEqual(3)
    expect(result.visionModel).toBe('findit-local-detector-1')
    expect(result.sceneTags.length).toBeGreaterThan(0)
    expect(result.placeName).toBeTruthy()

    for (const d of result.detections) {
      expect(d.confidence).toBeGreaterThanOrEqual(0.78)
      expect(d.confidence).toBeLessThanOrEqual(1)
      expect(d.boundingBoxes.length).toBeGreaterThan(0)
      for (const box of d.boundingBoxes) {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(1)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(1)
        expect(box.width).toBeGreaterThan(0)
        expect(box.height).toBeGreaterThan(0)
      }
    }
  })

  it('is deterministic across the facade entry point', async () => {
    const { analyzeImage } = await import('../src/lib/ai')
    const a = await analyzeImage({ imageDataUrl: 'payload', mimeType: 'image/jpeg' }, { allowCloud: false })
    const b = await analyzeImage({ imageDataUrl: 'payload', mimeType: 'image/jpeg' }, { allowCloud: false })
    expect(a).toEqual(b)
  })
})

describe('normalizeDetections', () => {
  it('fills missing categories and colors from labels', () => {
    const out = normalizeDetections([
      { label: 'black headphones', confidence: 0.9, boundingBoxes: [] } as never,
    ])
    expect(out[0].category).toBe('audio')
    expect(out[0].color).toBe('black')
  })
})