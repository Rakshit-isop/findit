import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/security'
import { objectHistory } from '@/lib/search'
import { AppShell } from '@/components/app-shell'
import { ObjectActions } from '@/components/object-actions'
import { EvidenceImage } from '@/components/evidence-image'
import { formatLastSeen, timelineEntry } from '@/lib/wording'
import { ArrowLeft, CheckCircle2, AlertCircle, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export const dynamic = 'force-dynamic'

export default async function ObjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireUser()

  const object = await prisma.object.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      name: true,
      category: true,
      color: true,
      brand: true,
      model: true,
      confirmed: true,
      createdAt: true,
      updatedAt: true,
    },
  })
  if (!object) notFound()

  const history = await objectHistory(prisma, user.id, object.id)

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <Link href="/objects" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">
          <ArrowLeft className="h-4 w-4" /> My things
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold uppercase text-gray-700 dark:text-gray-200"
              style={{ backgroundColor: object.color ?? '#e5e7eb' }}
            >
              {(object.name[0] ?? '?').toUpperCase()}
            </div>
            <div>
              <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                {object.name}
                {object.confirmed ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" /> It&apos;s mine
                  </Badge>
                ) : (
                  <Badge variant="warning" className="gap-1">
                    <AlertCircle className="h-3 w-3" /> Unconfirmed
                  </Badge>
                )}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
                <Badge variant="secondary" className="capitalize">{object.category}</Badge>
                {object.brand && <span>{object.brand}</span>}
                {object.model && <span>{object.model}</span>}
                {object.color && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: object.color }} /> {object.color}
                  </span>
                )}
              </p>
            </div>
          </div>
          <ObjectActions objectId={object.id} name={object.name} />
        </div>

        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-white">
            <Clock className="h-4 w-4 text-gray-400" /> Last-seen history
          </h2>

          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center dark:border-gray-700">
              <p className="text-sm text-gray-500">No sightings recorded for {object.name} yet.</p>
            </div>
          ) : (
            <ol className="space-y-4">
              {history.map((h, i) => (
                <li key={h.detectionId}>
                  <Link
                    href={`/memory/${h.mediaId}`}
                    className="flex items-start gap-4 rounded-2xl border border-gray-200 bg-white p-4 transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
                      {h.thumbnailUrl ? (
                        <EvidenceImage src={h.thumbnailUrl} box={parseBox(h.boundingBoxJson)} />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-gray-400">No photo</div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{timelineEntry(h.capturedAt, h.placeName)}</p>
                      <p className="mt-1 text-xs text-gray-400">
                        {i === 0 ? 'Most recent sighting' : `Sighting ${history.length - i} of ${history.length}`} · {formatLastSeen(h.capturedAt)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </AppShell>
  )
}

function parseBox(box: string | null | undefined): { x: number; y: number; width: number; height: number } | null {
  if (!box) return null
  try {
    const b = JSON.parse(box) as { x?: number; y?: number; width?: number; height?: number }
    if ([b.x, b.y, b.width, b.height].every((v) => typeof v === 'number' && v >= 0 && v <= 1)) {
      return { x: b.x!, y: b.y!, width: b.width!, height: b.height! }
    }
  } catch {
    return null
  }
  return null
}