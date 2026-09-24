import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/security'
import { AppShell } from '@/components/app-shell'
import { EvidenceViewer } from '@/components/evidence-viewer'
import { DetectionFeedback } from '@/components/detection-feedback'
import type { DetectionSummary } from '@/lib/api-types'
import { formatLastSeen, locationPhrase } from '@/lib/wording'
import { ArrowLeft, MapPin, Calendar, Sparkles, CheckCircle2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export const dynamic = 'force-dynamic'

export default async function MemoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ uploaded?: string }>
}) {
  const { id } = await params
  const { uploaded } = await searchParams
  const user = await requireUser()

  const media = await prisma.media.findFirst({
    where: { id, userId: user.id },
    include: {
      location: true,
      detections: {
        where: { status: { not: 'REJECTED' } },
        orderBy: { confidence: 'desc' },
        select: {
          id: true,
          label: true,
          category: true,
          confidence: true,
          boundingBoxJson: true,
          color: true,
          brand: true,
          model: true,
          status: true,
          matchConfidence: true,
          matchMethod: true,
          capturedAt: true,
          object: { select: { id: true, name: true } },
        },
      },
    },
  })

  if (!media) notFound()

  const detections: DetectionSummary[] = media.detections.map((d) => ({
    id: d.id,
    label: d.label,
    category: d.category,
    confidence: d.confidence,
    boundingBoxJson: d.boundingBoxJson,
    color: d.color,
    brand: d.brand,
    model: d.model,
    status: d.status,
    matchConfidence: d.matchConfidence,
    matchMethod: d.matchMethod,
    capturedAt: d.capturedAt.toISOString(),
    object: d.object,
  }))

  const sceneTags = safeTags(media.sceneTagsJson)
  const isVideo = media.type === 'VIDEO'
  const mediaUrl = `/${media.storeKey.replace(/^\//, '')}`
  const analyzing = media.analysisState === 'PENDING' || media.analysisState === 'PROCESSING'
  const failed = media.analysisState === 'FAILED'

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>

        {uploaded === '1' && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              <strong>Remembered!</strong> This capture is now part of your memory. Search &ldquo;where is…&rdquo; any time.
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
              {media.placeName || 'A captured moment'}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> {formatLastSeen(media.capturedAt)}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {locationPhrase({ placeName: media.placeName, hasEvidence: true, confidence: 0.9 })}
              </span>
            </p>
          </div>
          {media.visionModel && (
            <Badge variant="outline" className="gap-1">
              <Sparkles className="h-3 w-3" /> {media.visionModel}
            </Badge>
          )}
        </div>

        <div className="mt-5">
          <EvidenceViewer
            mediaUrl={mediaUrl}
            isVideo={isVideo}
            detections={detections}
            stateLabel={analyzing ? 'Analyzing…' : failed ? 'Analysis failed' : null}
          />
        </div>

        {analyzing && (
          <div className="mt-3 animate-pulse rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            We&apos;re still analyzing this capture. It will become searchable as soon as it&apos;s done.
          </div>
        )}
        {failed && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            Analysis failed for this capture. You can still see it here; it won&apos;t be searchable until it&apos;s retried.
          </div>
        )}

        {media.caption && <p className="mt-4 text-gray-700 dark:text-gray-300">{media.caption}</p>}

        {sceneTags.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-1.5">
            {sceneTags.map((t) => (
              <span key={t} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                {t}
              </span>
            ))}
          </div>
        )}

        {detections.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">
              What&apos;s here{detections.length ? ` (${detections.length})` : ''}
            </h2>
            <ul className="space-y-3">
              {detections.map((d) => (
                <li key={d.id} className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full border border-black/10"
                        style={{ backgroundColor: d.color ?? '#cbd5e1' }}
                        title={d.color ?? 'no color'}
                      />
                      <span className="font-semibold capitalize text-gray-900 dark:text-white">{d.label}</span>
                      <Badge variant="secondary" className="capitalize">
                        {d.category}
                      </Badge>
                    </div>
                    <span className="text-xs text-gray-400">
                      {(d.confidence * 100).toFixed(0)}% detected
                      {d.matchConfidence != null && ` · ${(d.matchConfidence * 100).toFixed(0)}% match`}
                    </span>
                  </div>
                  {d.status === 'UNCONFIRMED' && (
                    <div className="mt-3">
                      <DetectionFeedback
                        detection={{
                          id: d.id,
                          label: d.label,
                          status: d.status,
                          matchConfidence: d.matchConfidence,
                          objectId: d.object?.id ?? null,
                          objectName: d.object?.name ?? null,
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {detections.length === 0 && !analyzing && (
          <p className="mt-6 text-sm text-gray-500">No distinct belongings were found in this capture.</p>
        )}
      </div>
    </AppShell>
  )
}

function safeTags(json: string | null): string[] {
  if (!json) return []
  try {
    const arr = JSON.parse(json) as unknown
    if (Array.isArray(arr) && arr.every((t) => typeof t === 'string')) return arr as string[]
  } catch {
    return []
  }
  return []
}