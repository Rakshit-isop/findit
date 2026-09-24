// Google Gemini vision provider. Same robust parsing strategy as the OpenAI
// provider: strip fences, extract JSON, revalidate, default sensibly.

import { VisionProvider, AnalysisResult, VisionProviderError } from './types'
import { mapLabelToCategory, extractColor } from './labels'
import { normalizeDetections } from './local'
import { z } from 'zod'
import { extractJson } from './openai'

const PROVIDER = 'google'

const BoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
})

const RawObjectSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional(),
  confidence: z.number().min(0).max(1).default(0.8),
  bbox: BoxSchema.or(z.array(BoxSchema)).optional(),
  color: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
})

const RawResponseSchema = z.object({
  objects: z.array(RawObjectSchema).default([]),
  tags: z.array(z.string()).default([]),
  description: z.string().optional(),
  location: z.string().optional(),
})

const PROMPT = `You are a computer-vision assistant for a personal belongings memory app.
Analyze the image and return ONLY a JSON object (no markdown) with this exact shape:
{
  "objects": [
    {
      "name": "descriptive label, e.g. black over-ear headphones",
      "confidence": 0.0-1.0,
      "bbox": { "x": 0.0-1.0, "y": 0.0-1.0, "width": 0.0-1.0, "height": 0.0-1.0 } OR an array of boxes,
      "color": "optional",
      "brand": "optional",
      "model": "optional"
    }
  ],
  "tags": ["desk", "workspace", "indoor"],
  "description": "one sentence describing the scene",
  "location": "inferred place like desk, living room, bedroom"
}
Detect recognizable personal belongings: headphones, earbuds, phones, wallets, keys, bags, glasses, watches, laptops, chargers, books, bottles, remotes, shoes, toys, documents.
Bounding box coordinates are normalized to [0,1]. Prefer precision over exhaustive lists.`

export class GoogleVisionProvider implements VisionProvider {
  readonly id = 'google'

  /**
   * @param apiKey Gemini API key. When omitted (or empty) the provider falls
   * back to GOOGLE_AI_API_KEY in the server environment.
   */
  constructor(private readonly apiKey?: string) {}

  async analyze({ imageDataUrl, mimeType }: { imageDataUrl: string; mimeType: string }): Promise<AnalysisResult> {
    const apiKey = this.apiKey || process.env.GOOGLE_AI_API_KEY || ''
    if (!apiKey) throw new VisionProviderError('GOOGLE_AI_API_KEY is not configured', PROVIDER)

    const dataUrl = imageDataUrl.split(',')[1] ?? imageDataUrl

    let parsed: unknown
    try {
      const model = process.env.GOOGLE_VISION_MODEL ?? 'gemini-3.6-flash'
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: PROMPT },
                  { inline_data: { mime_type: mimeType === 'image/png' ? 'image/png' : 'image/jpeg', data: dataUrl } },
                ],
              },
            ],
            generationConfig: { temperature: 0.2, maxOutputTokens: 2500, responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(45_000),
        },
      )

      if (!response.ok) {
        throw new VisionProviderError(
          `Google returned ${response.status} ${response.statusText}`,
          PROVIDER,
          await response.text().catch(() => undefined),
        )
      }

      const body = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const content = body.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .filter(Boolean)
        .join('\n')
      if (!content) throw new VisionProviderError('Empty response from Google', PROVIDER, body)
      parsed = extractJson(content)
    } catch (error) {
      if (error instanceof VisionProviderError) throw error
      throw new VisionProviderError('Failed to reach Google AI', PROVIDER, error)
    }

    return mapGoogleResponse(parsed)
  }
}

function mapGoogleResponse(parsed: unknown): AnalysisResult {
  const result = RawResponseSchema.parse(parsed)
  const detections = normalizeDetections(
    result.objects.map((o) => {
      const boxes = Array.isArray(o.bbox) ? o.bbox : o.bbox ? [o.bbox] : []
      return {
        label: o.name,
        category: o.category || mapLabelToCategory(o.name),
        confidence: o.confidence,
        boundingBoxes: boxes,
        color: o.color ?? extractColor(o.name),
        brand: o.brand,
        model: o.model,
        attributes: {},
      }
    }),
  )
  return {
    detections,
    sceneTags: result.tags,
    description: result.description ?? 'A captured scene.',
    placeName: result.location,
    visionModel: process.env.GOOGLE_VISION_MODEL ?? 'gemini-3.6-flash',
    local: false,
  }
}