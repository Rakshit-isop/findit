'use client'

import Link from 'next/link'
import type { LastSightingResultShape } from '@/lib/api-types'
import { formatLastSeen, locationPhrase, confidenceLabel } from '@/lib/wording'
import { MapPin, Clock, ShieldAlert } from 'lucide-react'
import { EvidenceImage } from './evidence-image'

function parseBox(box: string | null | undefined): { x: number; y: number; width: number; height: number } | null {
  if (!box) return null
  try {
    const b = JSON.parse(box) as { x?: number; y?: number; width?: number; height?: number }
    if ([b.x, b.y, b.width, b.height].every((v) => typeof v === 'number' && v >= 0 && v <= 1)) {
      return { x: b.x!, y: b.y!, width: b.width!, height: b.height! }
    }
  } catch {
    return null
  }
  return null
}

/**
 * Phase 7 — the "last sighting" result:
 *   BLACK HEADPHONES — Last seen: Today, 6:42 PM — Likely location: Bedroom
 *   desk — Confidence: High — photo with the object highlighted.
 */
export function LastSightingCard({ result }: { result: LastSightingResultShape }) {
  const last = result.lastSighting
  const confidence = result.confidenceLevel
  const box = parseBox(last?.boundingBoxJson)
  const imageUrl = last?.thumbnailUrl ?? result.thumbnailUrl

  return (
    <Link
      href={result.kind === 'object' ? `/objects/${result.id}` : `/memory/${last?.mediaId ?? ''}`}
      className="group block overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="relative aspect-[7/5] w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
        {imageUrl ? (
          <EvidenceImage src={imageUrl} box={box} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-gray-400">No photo yet</div>
        )}
        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur ${
            confidence === 'high'
              ? 'bg-emerald-500/90 text-white'
              : confidence === 'medium'
                ? 'bg-amber-500/90 text-white'
                : 'bg-slate-500/90 text-white'
          }`}
        >
          Confidence · {confidenceLabel(confidence === 'high' ? 0.9 : confidence === 'medium' ? 0.6 : 0.3)}
        </span>
      </div>

      <div className="p-4">
        <h3 className="truncate text-lg font-bold tracking-tight text-gray-900 dark:text-white">
          {result.displayName}
        </h3>

        {last ? (
          <div className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-300">
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-gray-400" />
              Last seen: <span className="font-medium text-gray-900 dark:text-white">{formatLastSeen(last.capturedAt)}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-gray-400" />
              {locationPhrase({ placeName: last.placeName, hasEvidence: true, confidence: confNumber(confidence) })}
            </p>
          </div>
        ) : (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-gray-500">
            <ShieldAlert className="h-3.5 w-3.5" />
            I couldn&apos;t find enough evidence yet
          </p>
        )}

        <div className="mt-3 flex items-center justify-between text-xs text-gray-400">
          <span>{result.sightingCount} sighting{result.sightingCount === 1 ? '' : 's'}</span>
          <span className="font-medium text-blue-600 group-hover:underline dark:text-blue-400">View memory →</span>
        </div>
      </div>
    </Link>
  )
}

function confNumber(level: string): number {
  return level === 'high' ? 0.9 : level === 'medium' ? 0.6 : 0.3
}