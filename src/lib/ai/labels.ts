// Maps free-form AI labels and colors into FindIt's canonical category set so
// that search, matching and UI stay consistent regardless of which vision
// provider produced the label.

import { COLORS } from '@/lib/constants'

const CATEGORY_PATTERNS: Array<[string, RegExp]> = [
  ['audio', /headphone|earbud|earpod|airpod|headset|ear clip|earphone|in-ear|sound core|beats|jbl|sony (wh|wf)/i],
  ['phone', /phone|smartphone|iphone|android|handset|mobile|camera phone|pixel\b/i],
  ['wallet', /wallet|cardholder|card holder|money clip|purse|billfold|coin purse/i],
  ['keys', /key ?chain|key ?ring|house keys|car key|fob\b|key\b/i],
  ['bag', /bag|backpack|ruck?sack|handbag|tote|luggage|suitcase|camera bag|laptop bag|pouch|satchel/i],
  ['glasses', /glasses|spectacles|goggles|sunglasses|reading glass/i],
  ['watch', /watch|wristwatch|smartwatch|apple watch|timepiece/i],
  ['laptop', /laptop|notebook|macbook|ultrabook|thinkpad|gaming laptop|tablet pc|\bchromebook/i],
  ['charger', /charger|charging|power bank|powerbank|adapter|usb cable|usb-c|lightning cable|cable|extension cord|outlet plug/i],
  ['book', /book|novel|notebook|textbook|magazine|journal|paperback|hardcover/i],
  ['bottle', /bottle|water bottle|flask|thermos|tumbler|mug|cup|glass|drink/i],
  ['remote', /remote|remote control|gamepad|controller|joystick|steering wheel|clicker/i],
  ['shoes', /shoe|sneaker|trainer|boot\b|sandal|loafer|heel\b|boots|slipper/i],
  ['toy', /toy|action figure|lego|doll|plush|teddy|rubik|puzzle|board game|ball\b/i],
  ['document', /document|paper|passport|ID card|credit card|certificate|letter|receipt|file folder|envelope/i],
  ['watch', /fitbit|garmin\b/i],
]

/** Maps a raw AI label to a canonical FindIt category. Defaults to "other". */
export function mapLabelToCategory(label: string): string {
  for (const [category, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(label)) return category
  }
  return 'other'
}

/** Extracts a color name from a label/attributes string, if any. */
export function extractColor(text: string): string | undefined {
  const lower = text.toLowerCase()
  for (const color of COLORS) {
    if (new RegExp(`\\b${color}\\b`).test(lower)) return color
  }
  return undefined
}

/** Strips filler words so embeddings/keywords focus on the actual item. */
const STOP_WORDS = new Set([
  'where', 'are', 'my', 'is', 'the', 'a', 'an', 'did', 'i', 'last', 'seen', 'see',
  'put', 'find', 'have', 'has', 'do', 'you', 'want', 'of', 'at', 'in', 'on', 'to',
  'it', 'your', 'me', 'can', 'help', 'when', 'how', 'about', 'please', 'show',
  'go', 'gone', 'place', 'which', 'what', 'for', 'with', 'me',
  'looking', 'search', 'tell', 'know', 'was', 'were', 'am',
])

export function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
}

/** Normalizes predefined names like "My black headphones" into search tokens. */
export function cleanLabel(label: string): string {
  return label
    .replace(/^my\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}