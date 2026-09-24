'use client'

import { useMemo, useState } from 'react'
import type { DetectionSummary } from '@/lib/api-types'
import { useBlobUrl } from './local-hooks'

type Box = { x: number; y: number; width: number; height: number }

function parseBox(box: string | null | undefined): Box | null {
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
 * Evidence viewer: shows the original capture stored on this device and lets
 * the user spotlight a detected object.
 */
export function EvidenceViewer({
  mediaId,
  isVideo,
  detections,
  stateLabel,
}: {
  mediaId: string | undefined
  isVideo: boolean
  detections: DetectionSummary[]
  stateLabel?: string | null
}) {
  const mediaUrl = useBlobUrl(mediaId, 'original')
  const withBoxes = useMemo(
    () => detections.map((d) => ({ ...d, box: parseBox(d.boundingBoxJson) })).filter((d) => d.box) as (DetectionSummary & { box: Box })[],
    [detections],
  )
  const [selectedId, setSelectedId] = useState<string | null>(withBoxes[0]?.id ?? null)
  const selected = withBoxes.find((d) => d.id === selectedId) ?? withBoxes[0] ?? null

  const box = selected?.box ?? null

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-black dark:border-gray-800">
      <div className="relative w-full" style={{ aspectRatio: '4 / 3', maxHeight: 480 }}>
        {isVideo ? (
          mediaUrl ? (
            <video src={mediaUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/70">Loading…</div>
          )
        ) : mediaUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- device blob, not optimizable
          <img src={mediaUrl} alt="Evidence" className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-white/70">Loading…</div>
        )}
        {box && (
          <div className="pointer-events-none absolute inset-0">
            <div
              className="absolute rounded-md border-2 border-cyan-400 shadow-[0_0_0_2000px_rgba(0,0,0,0.5)]"
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.width * 100}%`,
                height: `${box.height * 100}%`,
              }}
            />
            {selected && (
              <span
                className="absolute max-w-[90%] truncate rounded bg-cyan-400 px-1.5 py-0.5 text-[10px] font-bold text-black"
                style={{
                  left: `${Math.min(90, box.x * 100)}%`,
                  top: `${Math.max(0, box.y * 100 - 9)}%`,
                }}
              >
                {selected.label}
              </span>
            )}
          </div>
        )}
        {!isVideo && !box && (
          <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-3">
            <span className="rounded-full bg-black/60 px-3 py-1 text-xs text-white backdrop-blur">Analysis finished</span>
          </div>
        )}
        {stateLabel || <></>}
      </div>

      {withBoxes.length > 1 && (
        <div className="flex flex-wrap gap-1.5 border-t border-white/10 bg-black p-3">
          {withBoxes.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedId(d.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                d.id === (selected?.id ?? null)
                  ? 'bg-cyan-400 text-black'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}