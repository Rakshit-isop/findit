// React hooks over the on-device store. Every hook re-reads when the store
// version bumps (after any write), so the UI always reflects the device data.

'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { subscribeToDb, dbVersionNow, getMedia, listMedia, getSettings, getBlob, getObject, localCounts } from '@/lib/local/db'
import type { LocalMedia, LocalDetection, LocalSettings, LocalObject, LocalObjectSummary, LocalLastSighting } from '@/lib/local/types'
import { memoryWithDetections, objectSummaries } from '@/lib/local/engine'
import { objectHistoryLocal } from '@/lib/local/search'

/** Re-renders any consumer every time the on-device store changes. */
export function useDbVersion(): number {
  return useSyncExternalStore(subscribeToDb, dbVersionNow, dbVersionNow)
}

export function useMediaList(): LocalMedia[] {
  const version = useDbVersion()
  const [media, setMedia] = useState<LocalMedia[]>([])
  useEffect(() => {
    let alive = true
    listMedia().then((m) => alive && setMedia(m))
    return () => {
      alive = false
    }
  }, [version])
  return media
}

export function useRecentMedia(limit = 6) {
  const all = useMediaList()
  return all.slice(0, limit)
}

export function useMedia(mediaId: string | undefined): LocalMedia | null {
  const version = useDbVersion()
  const [media, setMedia] = useState<LocalMedia | null>(null)
  useEffect(() => {
    if (!mediaId) return
    let alive = true
    getMedia(mediaId).then((m) => alive && setMedia(m ?? null))
    return () => {
      alive = false
    }
  }, [version, mediaId])
  return media
}

export function useMemoryWithDetections(mediaId: string | undefined): { media: LocalMedia | null; detections: LocalDetection[] } {
  const version = useDbVersion()
  const [data, setData] = useState<{ media: LocalMedia | null; detections: LocalDetection[] }>({ media: null, detections: [] })
  useEffect(() => {
    if (!mediaId) return
    let alive = true
    memoryWithDetections(mediaId).then((r) => alive && setData(r))
    return () => {
      alive = false
    }
  }, [version, mediaId])
  return data
}

export function useObjects(): LocalObjectSummary[] {
  const version = useDbVersion()
  const [objects, setObjects] = useState<LocalObjectSummary[]>([])
  useEffect(() => {
    let alive = true
    objectSummaries().then((o) => alive && setObjects(o))
    return () => {
      alive = false
    }
  }, [version])
  return objects
}

export function useObjectHistory(objectId: string | undefined): LocalLastSighting[] {
  const version = useDbVersion()
  const [history, setHistory] = useState<LocalLastSighting[]>([])
  useEffect(() => {
    if (!objectId) return
    let alive = true
    objectHistoryLocal(objectId).then((h) => alive && setHistory(h))
    return () => {
      alive = false
    }
  }, [version, objectId])
  return history
}

export function useGetObject(objectId: string | undefined): LocalObject | null {
  const version = useDbVersion()
  const [object, setObject] = useState<LocalObject | null>(null)
  useEffect(() => {
    if (!objectId) return
    let alive = true
    getObject(objectId).then((o) => alive && setObject(o ?? null))
    return () => {
      alive = false
    }
  }, [version, objectId])
  return object
}

export function useSettings(): LocalSettings | null {
  const version = useDbVersion()
  const [settings, setSettings] = useState<LocalSettings | null>(null)
  useEffect(() => {
    let alive = true
    getSettings().then((s) => alive && setSettings(s))
    return () => {
      alive = false
    }
  }, [version])
  return settings
}

export function useLocalCounts(): { media: number; objects: number } {
  const version = useDbVersion()
  const [counts, setCounts] = useState({ media: 0, objects: 0 })
  useEffect(() => {
    let alive = true
    localCounts().then((c) => alive && setCounts(c))
    return () => {
      alive = false
    }
  }, [version])
  return counts
}

/** Object URL for a stored blob (photos/video frames on the device). Blobs are
 * immutable once written, so the URL is created once per (mediaId, kind). */
export function useBlobUrl(mediaId: string | undefined, kind: 'thumb' | 'original' = 'thumb'): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!mediaId) return
    let alive = true
    let objectUrl: string | null = null
    getBlob(mediaId, kind).then((blob) => {
      if (!alive || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [mediaId, kind])
  return url
}