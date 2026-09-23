// OpenAI vision provider (gpt-4o). Robust to malformed/partial AI output:
// strips markdown fences, extracts the first JSON object, revalidates, and
// fills sensible defaults. All failures surface as VisionProviderError so the
// pipeline can degrade gracefully (e.g. fall back to local analysis).

import { VisionProvider, AnalysisResult, VisionProviderError } from './types'
import { mapLabelToCategory, extractColor } from './labels'
import { normalizeDetections } from './local'
import { z } from 'zod'

const PROVIDER = 'openai'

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

const SYSTEM_PROMPT = `You are a computer-vision assistant for a personal belongings memory app.
Analyze the image and return ONLY a JSON object (no markdown, no commentary) with this exact shape:
{
  "objects": [
    {
      "name": "descriptive label, e.g. black over-ear headphones",
      "confidence": 0.0-1.0,
      "bbox": { "x": 0.0-1.0, "y": 0.0-1.0, "width": 0.0-1.0, "height": 0.0-1.0 } OR an array of boxes,
      "color": "optional color",
      "brand": "optional known brand",
      "model": "optional known model"
    }
  ],
  "tags": ["desk", "workspace", "indoor"],
  "description": "one sentence describing the scene and where objects are",
  "location": "inferred place like desk, living room, bedroom, kitchen counter"
}
Detect recognizable personal belongings: headphones, earbuds, phones, wallets, keys, bags, glasses, watches, laptops, chargers, books, bottles, remotes, shoes, toys, documents.
Bounding box coordinates are normalized to [0,1] relative to the image.
Only list objects you are reasonably confident about. Prefer precision over exhaustive lists.`

export class OpenAiVisionProvider implements VisionProvider {
  readonly id = 'openai'

  async analyze({ imageDataUrl }: { imageDataUrl: string; mimeType: string }): Promise<AnalysisResult> {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new VisionProviderError('OPENAI_API_KEY is not configured', PROVIDER)

    let parsed: unknown
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.OPENAI_VISION_MODEL ?? 'gpt-4o',
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Analyze this image.' },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
          max_tokens: 2500,
          temperature: 0.2,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(45_000),
      })

      if (!response.ok) {
        throw new VisionProviderError(
          `OpenAI returned ${response.status} ${response.statusText}`,
          PROVIDER,
          await response.text().catch(() => undefined),
        )
      }

      const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
      const content = body.choices?.[0]?.message?.content
      if (!content) throw new VisionProviderError('Empty response from OpenAI', PROVIDER, body)
      parsed = extractJson(content)
    } catch (error) {
      if (error instanceof VisionProviderError) throw error
      throw new VisionProviderError('Failed to reach OpenAI', PROVIDER, error)
    }

    return mapResponse(parsed)
  }
}

export function extractJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  const start = cleaned.indexOf('{')
  if (start === -1) throw new VisionProviderError('No JSON object found in OpenAI response', PROVIDER, content)
  let depth = 0
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1)
        return JSON.parse(candidate) as unknown
      }
    }
  }
  throw new VisionProviderError('Unterminated JSON object in OpenAI response', PROVIDER, content)
}

export function mapResponse(parsed: unknown): AnalysisResult {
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
    visionModel: process.env.OPENAI_VISION_MODEL ?? 'gpt-4o',
    local: false,
  }
}