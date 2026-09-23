// Human-facing wording for timestamps, locations and confidence so the UI
// never claims precision it does not have.

export function formatLastSeen(date: Date | string, now: Date = new Date()): string {
  const d = new Date(date)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfGiven = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dayDiff = Math.round((startOfToday.getTime() - startOfGiven.getTime()) / 86_400_000)

  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

  if (dayDiff === 0) return `Today, ${time}`
  if (dayDiff === 1) return `Yesterday, ${time}`
  if (dayDiff > 1 && dayDiff < 7) {
    return `${d.toLocaleDateString('en-US', { weekday: 'long' })}, ${time}`
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatRelative(date: Date | string, now: Date = new Date()): string {
  const d = new Date(date)
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`
  return formatLastSeen(d, now)
}

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export function confidenceLevel(score: number | null | undefined): ConfidenceLevel {
  const s = score ?? 0
  if (s >= 0.72) return 'high'
  if (s >= 0.55) return 'medium'
  return 'low'
}

export function confidenceLabel(score: number | null | undefined): string {
  const level = confidenceLevel(score)
  return level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low'
}

/**
 * Location phrasing that never overstates certainty.
 * - confident name (user-confirmed location or captured with coordinates):
 *   "Last seen on your desk" / "Likely in the living room"
 * - no location at all: "Last detected here"
 * - no evidence at all: "I couldn't find enough evidence"
 */
export function locationPhrase(opts: {
  placeName?: string | null
  hasEvidence: boolean
  confidence: number | null | undefined
}): string {
  if (!opts.hasEvidence) return "I couldn't find enough evidence"
  if (!opts.placeName) return 'Last detected here'
  const level = confidenceLevel(opts.confidence)
  if (level === 'high') {
    return `Last seen ${preposition(opts.placeName)}`
  }
  return `Likely ${preposition(opts.placeName)}`
}

function preposition(place: string): string {
  const lower = place.toLowerCase()
  if (/^(desk|table|shelf|counter|couch|sofa|bed|floor|chair|stool|windowsill|nightstand)$/.test(lower)) {
    return `on your ${place}`
  }
  if (/^(car|drawer|bag|backpack|pocket|closet|wardrobe|cabinet|box)$/.test(lower)) {
    return `in your ${place}`
  }
  if (/^(bedroom|kitchen|living room|office|bathroom|entryway|hall|garage|study|dining room)$/.test(lower)) {
    return `in the ${place}`
  }
  return `at the ${place}`
}

/**
 * Renders an evidence caption: a timeline entry like
 * "Today 6:42 PM — on your desk".
 */
export function timelineEntry(capturedAt: Date | string, placeName?: string | null): string {
  const time = formatLastSeen(capturedAt)
  if (!placeName) return time
  return `${time} — ${preposition(placeName)}`
}