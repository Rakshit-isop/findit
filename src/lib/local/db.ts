// IndexedDB-backed on-device datastore. The phone is the source of truth:
// photos (as Blobs), memories, objects, detections and settings all live here.

import type { LocalMedia, LocalObject, LocalDetection, LocalSettings, LocalNotification, BlobKind } from './types'
import { blobId as makeBlobId } from './types'

const DB_NAME = 'findit-local'
const DB_VERSION = 1

const DEFAULT_SETTINGS: LocalSettings = {
  autoAnalysis: true,
  autoMatch: true,
  cloudProcessingEnabled: false,
  notificationsEnabled: true,
}

type StoreName = 'media' | 'blobs' | 'objects' | 'detections' | 'settings' | 'notifications' | 'meta'

let dbPromise: Promise<IDBDatabase> | null = null

export function uniqid(prefix = 'id'): string {
  const base = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${base}`
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('media')) {
        const s = db.createObjectStore('media', { keyPath: 'id' })
        s.createIndex('capturedAt', 'capturedAt')
      }
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('objects')) {
        const s = db.createObjectStore('objects', { keyPath: 'id' })
        s.createIndex('updatedAt', 'updatedAt')
      }
      if (!db.objectStoreNames.contains('detections')) {
        const s = db.createObjectStore('detections', { keyPath: 'id' })
        s.createIndex('mediaId', 'mediaId')
        s.createIndex('objectId', 'objectId')
      }
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('notifications')) {
        const s = db.createObjectStore('notifications', { keyPath: 'id' })
        s.createIndex('createdAt', 'createdAt')
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return dbPromise
}

function withStore<T>(name: StoreName, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(name, mode)
        const req = fn(tx.objectStore(name))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

async function getAllRecords<T>(storeName: StoreName): Promise<T[]> {
  return withStore<T[]>(storeName, 'readonly', (s) => s.getAll())
}

// ---- versioning / reactivity ----

let dbVersion = 0
const listeners = new Set<() => void>()

export function subscribeToDb(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Bumps the version so all data hooks re-read. Called after every write. */
export function bumpDb(): void {
  dbVersion++
  for (const fn of listeners) fn()
}

export function dbVersionNow(): number {
  return dbVersion
}

// ---- generic get/put/del ----

async function getRecord<T>(storeName: StoreName, key: string): Promise<T | undefined> {
  return withStore<T | undefined>(storeName, 'readonly', (s) => s.get(key))
}

async function putRecord(storeName: StoreName, value: unknown): Promise<void> {
  await withStore(storeName, 'readwrite', (s) => s.put(value as never))
  bumpDb()
}

async function delRecord(storeName: StoreName, key: string): Promise<void> {
  await withStore(storeName, 'readwrite', (s) => s.delete(key))
  bumpDb()
}

// ---- blobs ----

export function putBlob(mediaId: string, kind: BlobKind, blob: Blob): Promise<void> {
  return putRecord('blobs', { id: makeBlobId(mediaId, kind), blob })
}

export async function getBlob(mediaId: string, kind: BlobKind): Promise<Blob | undefined> {
  const record = await getRecord<{ id: string; blob: Blob }>('blobs', makeBlobId(mediaId, kind))
  return record?.blob
}

// ---- media ----

export function putMedia(media: LocalMedia): Promise<void> {
  return putRecord('media', media)
}

export async function updateMedia(id: string, patch: Partial<LocalMedia>): Promise<void> {
  const existing = await getRecord<LocalMedia>('media', id)
  if (existing) await putRecord('media', { ...existing, ...patch })
}

export function getMedia(id: string): Promise<LocalMedia | undefined> {
  return getRecord<LocalMedia>('media', id)
}

export async function listMedia(): Promise<LocalMedia[]> {
  const all = await getAllRecords<LocalMedia>('media')
  return all.sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))
}

// ---- detections ----

export function putDetection(d: LocalDetection): Promise<void> {
  return putRecord('detections', d)
}

export async function updateDetection(id: string, patch: Partial<LocalDetection>): Promise<void> {
  const existing = await getRecord<LocalDetection>('detections', id)
  if (existing) await putRecord('detections', { ...existing, ...patch })
}

export function getDetection(id: string): Promise<LocalDetection | undefined> {
  return getRecord<LocalDetection>('detections', id)
}

export async function listDetectionsForMedia(mediaId: string): Promise<LocalDetection[]> {
  const all = await getAllRecords<LocalDetection>('detections')
  return all.filter((d) => d.mediaId === mediaId).sort((a, b) => b.confidence - a.confidence)
}

export async function listDetectionsForObject(objectId: string): Promise<LocalDetection[]> {
  const all = await getAllRecords<LocalDetection>('detections')
  return all.filter((d) => d.objectId === objectId).sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))
}

export async function listUnlinkedDetections(): Promise<LocalDetection[]> {
  const all = await getAllRecords<LocalDetection>('detections')
  return all
    .filter((d) => d.objectId === null && d.status === 'UNCONFIRMED')
    .sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))
}

// ---- objects ----

export function putObject(o: LocalObject): Promise<void> {
  return putRecord('objects', o)
}

export async function updateObject(id: string, patch: Partial<LocalObject>): Promise<void> {
  const existing = await getRecord<LocalObject>('objects', id)
  if (existing) await putRecord('objects', { ...existing, ...patch, updatedAt: new Date().toISOString() })
}

export function getObject(id: string): Promise<LocalObject | undefined> {
  return getRecord<LocalObject>('objects', id)
}

export async function listObjects(): Promise<LocalObject[]> {
  const all = await getAllRecords<LocalObject>('objects')
  return all.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
}

export async function deleteDetectionEntry(id: string): Promise<void> {
  await delRecord('detections', id)
}

export async function deleteObjectEntry(id: string): Promise<void> {
  const detections = await listDetectionsForObject(id)
  for (const d of detections) {
    await updateDetection(d.id, { objectId: null, status: 'UNCONFIRMED', matchConfidence: null, matchMethod: null })
  }
  await delRecord('objects', id)
}

export async function deleteMediaEntry(id: string): Promise<void> {
  for (const d of await listDetectionsForMedia(id)) {
    await delRecord('detections', d.id)
  }
  await delRecord('blobs', makeBlobId(id, 'thumb'))
  await delRecord('blobs', makeBlobId(id, 'original'))
  await delRecord('media', id)
}

// ---- settings ----

export async function getSettings(): Promise<LocalSettings> {
  const stored = await getRecord<{ id: string; values: LocalSettings }>('settings', 'local')
  return stored ? { ...DEFAULT_SETTINGS, ...stored.values } : DEFAULT_SETTINGS
}

export async function saveSettings(patch: Partial<LocalSettings>): Promise<void> {
  const current = await getRecord<{ id: string; values: LocalSettings }>('settings', 'local')
  await putRecord('settings', { id: 'local', values: { ...current?.values, ...patch } })
}

// ---- notifications ----

export function putNotification(n: LocalNotification): Promise<void> {
  return putRecord('notifications', n)
}

// ---- bulk ----

export async function deleteAllLocalData(): Promise<void> {
  const db = await openDb()
  const names: StoreName[] = ['media', 'blobs', 'objects', 'detections', 'notifications', 'meta', 'settings']
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([...names], 'readwrite')
    for (const name of names) tx.objectStore(name).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  bumpDb()
}

export async function localCounts(): Promise<{ media: number; objects: number }> {
  const [media, objects] = await Promise.all([getAllRecords<LocalMedia>('media'), getAllRecords<LocalObject>('objects')])
  return { media: media.length, objects: objects.length }
}

export async function exportLocalData(): Promise<unknown> {
  const [media, objects, detections, settings] = await Promise.all([
    getAllRecords<LocalMedia>('media'),
    getAllRecords<LocalObject>('objects'),
    getAllRecords<LocalDetection>('detections'),
    getSettings(),
  ])
  return {
    exportedAt: new Date().toISOString(),
    media: media.map((m) => ({ ...m, embedding: undefined })),
    objects: objects.map((o) => ({ ...o, embedding: undefined })),
    detections: detections.map((d) => ({ ...d, embedding: undefined })),
    settings,
  }
}