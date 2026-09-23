// Central zod schemas for API request validation. Uses only zod v4-safe API
// forms (z.email(), z.record(key, value), etc.).

import { z } from 'zod'
import { ALLOWED_IMAGE_MIME, ALLOWED_VIDEO_MIME } from './constants'

export const emailSchema = z.email()
export const passwordSchema = z.string().min(8).max(200)

export const registerSchema = z.object({
  email: emailSchema.toLowerCase().trim(),
  password: passwordSchema,
  name: z.string().min(1).max(100).optional(),
})

export const signInSchema = z.object({
  email: z.email().trim(),
  password: z.string().min(1),
})

export const mediaCreateSchema = z.object({
  type: z.enum(['PHOTO', 'VIDEO']).default('PHOTO'),
  caption: z.string().max(500).optional(),
  capturedAt: z.coerce.date().optional(),
  placeName: z.string().max(200).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  locationName: z.string().max(200).optional(),
  durationMs: z.coerce.number().int().min(0).optional(),
  skipAnalysis: z.boolean().optional(),
})

export const objectCreateSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.string().max(50).optional().default('other'),
  color: z.string().max(50).optional(),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  description: z.string().max(1000).optional(),
  detectionId: z.string().min(1).optional(),
})

export const objectUpdateSchema = objectCreateSchema.partial().extend({
  confirmed: z.boolean().optional(),
})

export const confirmSchema = z.object({
  decision: z.enum(['CONFIRM', 'REJECT', 'RENAME', 'ASSIGN']),
  customName: z.string().min(1).max(100).optional(),
})

export const settingsSchema = z.object({
  autoAnalysis: z.boolean().optional(),
  autoMatch: z.boolean().optional(),
  cloudProcessingEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
})

export const allowedMediaMime = [...ALLOWED_IMAGE_MIME, ...ALLOWED_VIDEO_MIME] as readonly string[]

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})