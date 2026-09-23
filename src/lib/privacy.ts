// Privacy controls: full data export and "delete all memories".
// Both operate strictly within one user's data.

import type { PrismaClient } from '@prisma/client'
import { deleteUserMedia } from './storage'

export interface UserExport {
  exportedAt: string
  schemaVersion: 1
  user: { id: string; email: string; name: string | null; createdAt: string }
  settings: unknown
  locations: unknown[]
  media: unknown[]
  objects: unknown[]
  detections: unknown[]
  confirmations: unknown[]
  notifications: unknown[]
}

export async function exportUserData(db: PrismaClient, userId: string): Promise<UserExport> {
  const [user, settings, locations, media, objects, detections, confirmations, notifications] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, createdAt: true },
    }),
    db.settings.findUnique({ where: { userId } }),
    db.location.findMany({ where: { userId } }),
    db.media.findMany({ where: { userId }, orderBy: { capturedAt: 'desc' } }),
    db.object.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
    db.detection.findMany({ where: { userId }, orderBy: { capturedAt: 'desc' } }),
    db.confirmation.findMany({ where: { userId } }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
  ])

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    user: user ? { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt.toISOString() } : { id: userId, email: '', name: null, createdAt: '' },
    settings: settings ?? null,
    locations,
    media,
    objects,
    detections,
    confirmations,
    notifications,
  }
}

/** Deletes every memory, object, detection and related data, keeping the account. */
export async function deleteAllUserData(db: PrismaClient, userId: string): Promise<void> {
  await db.confirmation.deleteMany({ where: { userId } })
  await db.notification.deleteMany({ where: { userId } })
  await db.detection.deleteMany({ where: { userId } })
  await db.object.deleteMany({ where: { userId } })
  await db.media.deleteMany({ where: { userId } })
  await db.location.deleteMany({ where: { userId } })
  await db.settings.deleteMany({ where: { userId } })
  await deleteUserMedia(userId)
}

/** Deletes a single media item and all its detections + stored files. */
export async function deleteMedia(db: PrismaClient, userId: string, mediaId: string): Promise<boolean> {
  const media = await db.media.findFirst({ where: { id: mediaId, userId } })
  if (!media) return false
  await db.detection.deleteMany({ where: { mediaId: media.id } })
  await db.media.delete({ where: { id: media.id } })
  const { deleteStored } = await import('./storage')
  await Promise.all([
    deleteStored(media.storeKey).catch(() => undefined),
    media.thumbnailKey ? deleteStored(media.thumbnailKey).catch(() => undefined) : Promise.resolve(),
  ])
  return true
}