// Stateless relay: forwards a small on-device image to Google Gemini and
// returns the description. It never reads or writes the datastore and never
// stores the image — the phone remains the only home of the user's data.

import { GoogleVisionProvider } from '@/lib/ai/google'
import type { AnalysisResult } from '@/lib/ai/types'

export const dynamic = 'force-dynamic'

const MAX_IMAGE_BYTES = 400_000

// The Gemini API key for the relay. GOOGLE_AI_API_KEY in the server
// environment takes precedence; the bundled key below is the fallback so the
// relay works without any extra configuration on your host. Keep this file
// out of public forks — it is the app's server-side secret.
const GOOGLE_API_KEY = process.env.GOOGLE_AI_API_KEY ?? 'AQ.Ab8RN6KvF-3Z0S-X27MgnIOtUqhfFhNdglWpb_X_q3msaixVHg'

export async function POST(request: Request) {
  if (!GOOGLE_API_KEY) {
    return new Response(JSON.stringify({ error: 'AI is not configured on this server.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request body.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }

  const image = (body as { image?: unknown })?.image
  const mimeType = (body as { mimeType?: unknown })?.mimeType
  if (typeof image !== 'string' || !image.startsWith('data:image/')) {
    return new Response(JSON.stringify({ error: 'A data:image URL is required.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }
  if (image.length > MAX_IMAGE_BYTES) {
    return new Response(JSON.stringify({ error: 'Image is too large to relay.' }), { status: 413, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const provider = new GoogleVisionProvider(GOOGLE_API_KEY)
    const result: AnalysisResult = await provider.analyze({
      imageDataUrl: image,
      mimeType: typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg',
    })
    return Response.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return new Response(JSON.stringify({ error: message }), { status: 502, headers: { 'Content-Type': 'application/json' } })
  }
}