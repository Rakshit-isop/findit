// Client-side cache used by Offline Mode. Everything here must stay
// browser-safe (no server imports, localStorage via typeof window guards).
//
// While online, successful search results are snapshotted to localStorage.
// While offline, searches run a basic token match against that snapshot so
// the user can still remember where things were — clearly labelled as a
// basic/local search, not an AI one.

import type { LastSightingResultShape } from '@/lib/api-types'

export interface OfflineSearchSnapshot {
  savedAt: number
  results: LastSightingResultShape[]
}

const SEARCH_KEY = 'findit.offline.search'

export function saveSearchResults(results: LastSightingResultShape[]): void {
  try {
    if (typeof window === 'undefined') return
    const snapshot: OfflineSearchSnapshot = { savedAt: Date.now(), results }
    localStorage.setItem(SEARCH_KEY, JSON.stringify(snapshot))
  } catch {
    // storage unavailable — offline mode just degrades further
  }
}

export function loadSearchResults(): OfflineSearchSnapshot | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = localStorage.getItem(SEARCH_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as OfflineSearchSnapshot
    if (!Array.isArray(parsed.results)) return null
    return parsed
  } catch {
    return null
  }
}

function tokens(query: string): string[] {
  return query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
}

/**
 * Basic offline search: token-match against the last known good results.
 * Returns results sorted by how many tokens matched the label.
 */
export function localSearch(query: string): LastSightingResultShape[] {
  const snapshot = loadSearchResults()
  if (!snapshot) return []
  const terms = tokens(query)
  if (terms.length === 0) return snapshot.results

  const scored = snapshot.results.map((r) => {
    let score = 0
    const haystack = `${r.displayName} ${r.category} ${r.color ?? ''}`.toLowerCase()
    for (const term of terms) {
      if (r.displayName.toLowerCase().includes(term)) score += 2
      else if (haystack.includes(term)) score += 1
    }
    return { r, score }
  })
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r)
}