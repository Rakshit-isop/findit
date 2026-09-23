import { describe, it, expect } from 'vitest'
import { extractKeywords, extractColor, mapLabelToCategory, cleanLabel } from '../src/lib/ai/labels'

describe('cleanLabel', () => {
  it('strips the "my" prefix', () => {
    expect(cleanLabel('My black headphones')).toBe('black headphones')
    expect(cleanLabel('my black headphones')).toBe('black headphones')
  })

  it('normalizes whitespace', () => {
    expect(cleanLabel('  blue   backpack  ')).toBe('blue backpack')
  })
})

describe('extractKeywords', () => {
  it('strips stop words and punctuation from a natural-language query', () => {
    expect(extractKeywords('Where are my black headphones?')).toEqual(['black', 'headphones'])
  })

  it('keeps meaningful words only', () => {
    expect(extractKeywords('blue')).toEqual(['blue'])
    expect(extractKeywords('at the desk')).toEqual(['desk'])
  })
})

describe('extractColor', () => {
  it('finds word-boundary colors in labels', () => {
    expect(extractColor('black over-ear headphones')).toBe('black')
    expect(extractColor('silver laptop')).toBe('silver')
    expect(extractColor('clear water bottle')).toBeUndefined()
  })

  it('returns undefined when no known color present', () => {
    expect(extractColor('paper documents')).toBeUndefined()
  })
})

describe('mapLabelToCategory', () => {
  it('maps common belongings to canonical categories', () => {
    expect(mapLabelToCategory('black over-ear headphones')).toBe('audio')
    expect(mapLabelToCategory('white wireless earbuds')).toBe('audio')
    expect(mapLabelToCategory('black smartphone')).toBe('phone')
    expect(mapLabelToCategory('brown wallet')).toBe('wallet')
    expect(mapLabelToCategory('house keys')).toBe('keys')
    expect(mapLabelToCategory('blue backpack')).toBe('bag')
    expect(mapLabelToCategory('silver laptop')).toBe('laptop')
    expect(mapLabelToCategory('usb cable')).toBe('charger')
  })

  it('falls back to other for unknown items', () => {
    expect(mapLabelToCategory('mystery gadget')).toBe('other')
    expect(mapLabelToCategory('')).toBe('other')
  })
})