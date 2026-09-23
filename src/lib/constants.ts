// Central, typed constants used across the FindIt application.

export const MEDIA_TYPE_PHOTO = 'PHOTO' as const
export const MEDIA_TYPE_VIDEO = 'VIDEO' as const

export const ANALYSIS_PENDING = 'PENDING' as const
export const ANALYSIS_PROCESSING = 'PROCESSING' as const
export const ANALYSIS_COMPLETED = 'COMPLETED' as const
export const ANALYSIS_FAILED = 'FAILED' as const
export const ANALYSIS_SKIPPED = 'SKIPPED' as const

export const DETECTION_UNCONFIRMED = 'UNCONFIRMED' as const
export const DETECTION_ASSIGNED = 'ASSIGNED' as const
export const DETECTION_CONFIRMED = 'CONFIRMED' as const
export const DETECTION_REJECTED = 'REJECTED' as const

export const CONFIRM_CONFIRM = 'CONFIRM' as const
export const CONFIRM_REJECT = 'REJECT' as const
export const CONFIRM_RENAME = 'RENAME' as const
export const CONFIRM_ASSIGN = 'ASSIGN' as const

// Belonging categories the app understands. Detection labels from any vision
// provider are mapped onto this set (see lib/ai/labels.ts).
export const CATEGORIES = [
  'audio', // headphones, earbuds, speakers
  'phone',
  'wallet',
  'keys',
  'bag',
  'glasses',
  'watch',
  'laptop',
  'charger',
  'book',
  'bottle',
  'remote',
  'shoes',
  'toy',
  'document',
  'other',
] as const

export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABELS: Record<string, string> = {
  audio: 'Headphones & Audio',
  phone: 'Phone',
  wallet: 'Wallet',
  keys: 'Keys',
  bag: 'Bags',
  glasses: 'Glasses',
  watch: 'Watch',
  laptop: 'Laptop',
  charger: 'Charger & Cables',
  book: 'Books & Documents',
  bottle: 'Bottles',
  remote: 'Remotes',
  shoes: 'Shoes',
  toy: 'Toys',
  document: 'Documents',
  other: 'Other',
}

export const COLORS = [
  'black',
  'white',
  'grey',
  'gray',
  'silver',
  'blue',
  'red',
  'green',
  'yellow',
  'brown',
  'orange',
  'purple',
  'pink',
  'gold',
  'teal',
] as const

// Allowed upload types and size caps.
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'] as const
export const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'] as const
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export const EMBEDDING_DIM = 128

export const VISION_MODELS: Record<string, string> = {
  openai: 'gpt-4o',
  google: 'gemini-2.0-flash',
  local: 'findit-local-detector-1',
}