// Vision facade. This is the ONLY import the rest of the application uses to
// run computer vision. Provider selection honors:
//   VISION_PROVIDER = openai | google | local | auto (default)
// and the user's `cloudProcessingEnabled` setting — when cloud processing is
// disabled, a local provider is always used.
//
// Cloud failures degrade to the local provider instead of crashing the
// capture pipeline; failures are logged for diagnostics.

import { VisionProvider, AnalysisResult, AnalyzeImageRequest, VisionProviderError } from './types'
import { LocalVisionProvider } from './local'
import { OpenAiVisionProvider } from './openai'
import { GoogleVisionProvider } from './google'
import { logWarn } from '@/lib/logger'

export * from './types'
export { LocalVisionProvider } from './local'
export { OpenAiVisionProvider } from './openai'
export { GoogleVisionProvider } from './google'
export { rankObjectMatches, tierFor, HIGH_AUTO_CONFIRM, MEDIUM_REQUIRES_CONFIRM } from './matcher'
export { embedText, cosineSimilarity, detectionEmbeddingText, parseEmbedding, EMBEDDING_MODEL_LITE, EMBEDDING_MODEL_OPENAI } from './embeddings'
export { mapLabelToCategory, extractColor, extractKeywords, cleanLabel } from './labels'

const localProvider = new LocalVisionProvider()

export type VisionKind = 'openai' | 'google' | 'local' | 'auto'

export function resolveVisionProvider(kind?: VisionKind): VisionProvider {
  const requested = (kind ?? process.env.VISION_PROVIDER as VisionKind | undefined ?? 'auto') as VisionKind
  switch (requested) {
    case 'openai':
      return new OpenAiVisionProvider()
    case 'google':
      return new GoogleVisionProvider()
    case 'local':
      return localProvider
    case 'auto':
    default: {
      if (process.env.OPENAI_API_KEY) return new OpenAiVisionProvider()
      if (process.env.GOOGLE_AI_API_KEY) return new GoogleVisionProvider()
      return localProvider
    }
  }
}

export interface AnalyzeOptions {
  /** When false, cloud vision is skipped entirely (privacy default). */
  allowCloud?: boolean
}

/**
 * Analyzes an image. Never throws: on provider failure it degrades to the
 * local detector and logs the error so capture always succeeds.
 */
export async function analyzeImage(
  request: AnalyzeImageRequest,
  options: AnalyzeOptions = {},
): Promise<AnalysisResult> {
  const allowCloud = options.allowCloud !== false
  const provider = resolveVisionProvider()

  if (!allowCloud && !isLocal(provider)) {
    return localProvider.analyze(request)
  }

  try {
    return await provider.analyze(request)
  } catch (error) {
    if (error instanceof VisionProviderError) {
      logWarn('analyzeImage', `${provider.id} failed: ${error.message}`, { raw: error.raw })
    } else {
      logWarn('analyzeImage', `Unknown failure from ${provider.id}: ${String(error)}`)
    }
    if (isLocal(provider)) {
      return emptyAnalysis(provider.id)
    }
    return localProvider.analyze(request)
  }
}

function isLocal(provider: VisionProvider): boolean {
  return provider.id === 'local'
}

function emptyAnalysis(visionModel: string): AnalysisResult {
  return {
    detections: [],
    sceneTags: [],
    description: 'No objects detected.',
    visionModel,
    local: true,
  }
}