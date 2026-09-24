// On-device data model. Everything here is JSON-serializable so it can live in
// IndexedDB on the phone. Mirrors the server schema, minus user columns —
// this app is single-owner and the device IS the datastore.

export interface LocalMedia {
  id: string
  type: 'PHOTO' | 'VIDEO'
  fileName: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  durationMs: number | null
  caption: string | null
  description: string | null
  placeName: string | null
  sceneTags: string[]
  capturedAt: string
  createdAt: string
  analysisState: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED'
  analysisError: string | null
  visionModel: string | null
  embedding: number[] | null
  embeddingModel: string | null
}

export interface LocalObject {
  id: string
  name: string
  autoName: string | null
  category: string
  color: string | null
  brand: string | null
  model: string | null
  description: string | null
  confirmed: boolean
  thumbnailMediaId: string | null
  embedding: number[] | null
  embeddingModel: string | null
  createdAt: string
  updatedAt: string
}

export type DetectionStatus = 'UNCONFIRMED' | 'ASSIGNED' | 'CONFIRMED' | 'REJECTED'

export interface LocalDetection {
  id: string
  mediaId: string
  objectId: string | null
  label: string
  category: string
  confidence: number
  boundingBoxJson: string | null
  color: string | null
  brand: string | null
  model: string | null
  features: Record<string, unknown>
  embedding: number[] | null
  embeddingModel: string | null
  status: DetectionStatus
  matchConfidence: number | null
  matchMethod: string | null
  capturedAt: string
  createdAt: string
}

export interface LocalSettings {
  autoAnalysis: boolean
  autoMatch: boolean
  cloudProcessingEnabled: boolean
  notificationsEnabled: boolean
}

export interface LocalNotification {
  id: string
  type: string
  title: string
  body: string | null
  dataJson: string | null
  read: boolean
  createdAt: string
}

export type BlobKind = 'thumb' | 'original'

export function blobId(mediaId: string, kind: BlobKind): string {
  return `${mediaId}:${kind}`
}

export interface LocalLastSighting {
  detectionId: string
  mediaId: string
  thumbnailMediaId: string | null
  capturedAt: string
  placeName: string | null
  boundingBoxJson: string | null
}

export interface LocalSearchResult {
  kind: 'object' | 'detection'
  id: string
  displayName: string
  category: string
  color: string | null
  thumbnailMediaId: string | null
  matchScore: number
  confidenceLevel: 'high' | 'medium' | 'low'
  sightingCount: number
  lastSighting: LocalLastSighting | null
}

export interface LocalObjectSummary {
  id: string
  name: string
  category: string
  color: string | null
  brand: string | null
  model: string | null
  confirmed: boolean
  updatedAt: string
  sightingCount: number
  thumbnailMediaId: string | null
  lastDetection: { id: string; capturedAt: string; mediaId: string } | null
}

export interface LocalCounts {
  media: number
  objects: number
}