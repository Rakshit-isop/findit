'use client'

/**
 * Renders an on-device evidence photo with the detected object's bounding box
 * highlighted. The overlay layer stays perfectly aligned with the image.
 */
import { LocalImage } from './local-image'

export function EvidenceImage({
  mediaId,
  box,
  alt = 'Evidence',
}: {
  mediaId: string | null | undefined
  box: { x: number; y: number; width: number; height: number } | null
  alt?: string
}) {
  return (
    <div className="relative h-full w-full">
      {mediaId ? (
        <LocalImage mediaId={mediaId} kind="thumb" alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-gray-400">No photo yet</div>
      )}
      {box && (
        <>
          <div
            className="pointer-events-none absolute rounded-md border-2 border-cyan-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]"
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.width * 100}%`,
              height: `${box.height * 100}%`,
            }}
          />
          <div
            className="pointer-events-none absolute"
            style={{
              left: `${box.x * 100}%`,
              top: `${Math.max(0, box.y * 100 - 9)}%`,
            }}
          >
            <span className="rounded bg-cyan-400 px-1.5 py-0.5 text-[10px] font-bold text-black">Highlighted</span>
          </div>
        </>
      )}
    </div>
  )
}