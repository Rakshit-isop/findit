// Plain JSON shapes shared between API routes and client components.
// Must NOT import any server-only code.

export interface BoundingBoxShape {
  x: number
  y: number
  width: number
  height: number
}

export interface DetectionSummary {
  id: string
  label: string
  category: string
  confidence: number
  boundingBoxJson: string | null
  color: string | null
  brand: string | null
  model: string | null
  status: string
  matchConfidence: number | null
  matchMethod: string | null
  capturedAt: string
  object?: { id: string; name: string } | null
}

export interface MediaSummary {
  id: string
  type: 'PHOTO' | 'VIDEO'
  fileName: string
  storeKey: string
  mimeType: string
  thumbnailUrl: string | null
  caption: string | null
  placeName: string | null
  locationId: string | null
  latitude: number | null
  longitude: number | null
  capturedAt: string
  analysisState: string
  description: string | null
  sceneTagsJson: string | null
  visionModel: string | null
  detections: DetectionSummary[]
  location?: LocationSummary | null
}

export interface ObjectSummary {
  id: string
  name: string
  category: string
  color: string | null
  brand: string | null
  model: string | null
  thumbnailUrl: string | null
  confirmed: boolean
  updatedAt: string
  sightingCount: number
  lastSighting?: LastSightingShape | null
}

export interface LastSightingShape {
  detectionId: string
  mediaId: string
  thumbnailUrl: string | null
  mediaUrl: string | null
  capturedAt: string
  placeName: string | null
  boundingBoxJson: string | null
}

export interface LastSightingResultShape {
  kind: 'object' | 'detection'
  id: string
  displayName: string
  category: string
  color?: string | null
  thumbnailUrl?: string | null
  matchScore: number
  confidenceLevel: 'high' | 'medium' | 'low'
  sightingCount: number
  lastSighting: LastSightingShape | null
}

export interface LocationSummary {
  id: string
  name: string
  kind: string
  latitude: number | null
  longitude: number | null
  address: string | null
}

export interface SettingsSummary {
  id: string
  autoAnalysis: boolean
  autoMatch: boolean
  cloudProcessingEnabled: boolean
  notificationsEnabled: boolean
}

export interface NotificationSummary {
  id: string
  type: string
  title: string
  body: string | null
  dataJson: string | null
  read: boolean
  createdAt: string
}