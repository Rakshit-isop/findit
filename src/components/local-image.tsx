'use client'

/* eslint-disable @next/next/no-img-element -- photos are device blobs (object URLs), so next/image optimization does not apply */

import { useBlobUrl } from './local-hooks'
import type { CSSProperties } from 'react'

/**
 * Renders a photo stored on the device. Plain <img> with an object URL because
 * stored blobs can't go through the Next.js image optimizer.
 */
export function LocalImage({
  mediaId,
  kind = 'thumb',
  alt = '',
  className,
  style,
}: {
  mediaId: string | null | undefined
  kind?: 'thumb' | 'original'
  alt?: string
  className?: string
  style?: CSSProperties
}) {
  const src = useBlobUrl(mediaId ?? undefined, kind)
  if (!src) return null
  return <img src={src} alt={alt} className={className} style={style} draggable={false} />
}