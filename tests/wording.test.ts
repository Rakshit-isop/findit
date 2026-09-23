import { describe, it, expect } from 'vitest'
import { formatLastSeen, formatRelative, confidenceLabel, locationPhrase, timelineEntry } from '../src/lib/wording'

const NOW = new Date('2026-09-23T12:00:00')

describe('formatLastSeen', () => {
  it('formats today with a friendly label', () => {
    expect(formatLastSeen('2026-09-23T18:42:00', NOW)).toBe('Today, 6:42 PM')
  })

  it('formats yesterday', () => {
    expect(formatLastSeen('2026-09-22T09:05:00', NOW)).toBe('Yesterday, 9:05 AM')
  })

  it('falls back to a dated form for older sightings', () => {
    const out = formatLastSeen('2026-01-05T10:00:00', NOW)
    expect(out).toMatch(/\d+.*2026|2026.*\d+/)
  })
})

describe('formatRelative', () => {
  it('handles seconds, minutes, hours, days', () => {
    expect(formatRelative(new Date('2026-09-23T11:59:40'), NOW)).toBe('just now')
    expect(formatRelative(new Date('2026-09-23T11:50:00'), NOW)).toBe('10 min ago')
    expect(formatRelative(new Date('2026-09-23T09:00:00'), NOW)).toBe('3 hr ago')
    expect(formatRelative(new Date('2026-09-20T12:00:00'), NOW)).toBe('3 days ago')
  })
})

describe('confidenceLabel', () => {
  it('labels the tiers honestly', () => {
    expect(confidenceLabel(0.9)).toBe('High')
    expect(confidenceLabel(0.6)).toBe('Medium')
    expect(confidenceLabel(0.2)).toBe('Low')
    expect(confidenceLabel(null)).toBe('Low')
  })
})

describe('locationPhrase', () => {
  it('never overclaims without evidence', () => {
    expect(locationPhrase({ placeName: 'bedroom', hasEvidence: false, confidence: 0.9 })).toBe("I couldn't find enough evidence")
    expect(locationPhrase({ placeName: null, hasEvidence: true, confidence: 0.9 })).toBe('Last detected here')
  })

  it('uses definite wording for confident locations', () => {
    expect(locationPhrase({ placeName: 'desk', hasEvidence: true, confidence: 0.9 })).toBe('Last seen on your desk')
  })

  it('uses hedged wording for unsure locations', () => {
    expect(locationPhrase({ placeName: 'living room', hasEvidence: true, confidence: 0.4 })).toBe('Likely in the living room')
  })
})

describe('timelineEntry', () => {
  it('combines time and place', () => {
    const past = new Date(Date.now() - 40 * 86_400_000).toISOString()
    expect(timelineEntry(past, 'kitchen counter')).toMatch(/ — at the kitchen counter$/)
    expect(timelineEntry(past, 'desk')).toMatch(/ — on your desk$/)
    expect(timelineEntry(past, 'bedroom')).toMatch(/ — in the bedroom$/)
  })

  it('omits place when absent', () => {
    expect(timelineEntry('2020-01-01T10:00:00')).not.toContain(' — ')
  })
})