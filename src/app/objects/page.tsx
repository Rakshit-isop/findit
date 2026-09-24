import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/security'

export const dynamic = 'force-dynamic'
import Image from 'next/image'
import { AppShell } from '@/components/app-shell'
import { ObjectCreate } from '@/components/object-create'
import { formatRelative } from '@/lib/wording'
import { mediaUrl } from '@/lib/media-url'
import { Package, CheckCircle2, AlertCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import Link from 'next/link'

export default async function ObjectsPage() {
  const user = await requireUser()

  const objects = await prisma.object.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      category: true,
      color: true,
      brand: true,
      model: true,
      confirmed: true,
      thumbnailUrl: true,
      _count: { select: { detections: { where: { status: { not: 'REJECTED' } } } } },
      detections: {
        where: { status: { not: 'REJECTED' } },
        orderBy: { capturedAt: 'desc' },
        take: 1,
        select: { capturedAt: true, media: { select: { thumbnailKey: true } } },
      },
    },
  })

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">My things</h1>
            <p className="mt-1 text-sm text-gray-500">
              {objects.length} thing{objects.length === 1 ? '' : 's'} · things you confirmed are tracked more precisely
            </p>
          </div>
          <ObjectCreate />
        </div>

        {objects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 py-16 text-center dark:border-gray-700">
            <Package className="mx-auto h-12 w-12 text-gray-300 dark:text-gray-600" />
            <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">No things tracked yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">
              When you capture a photo, FindIt spots the belongings in it. Answer&ldquo;Is this your …?&rdquo; once and it will
              start remembering that thing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {objects.map((o) => {
              const latest = o.detections[0] ?? null
              const thumb = o.thumbnailUrl ? mediaUrl(o.thumbnailUrl) : mediaUrl(latest?.media.thumbnailKey)
              return (
                <Link
                  key={o.id}
                  href={`/objects/${o.id}`}
                  className="flex items-start gap-4 rounded-2xl border border-gray-200 bg-white p-4 transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
                >
                  {thumb ? (
                    <Image src={thumb} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-lg font-bold uppercase text-gray-500 dark:bg-gray-800">
                      {(o.name[0] ?? '?').toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-semibold text-gray-900 dark:text-white">{o.name}</h3>
                      {o.confirmed ? (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" /> It&apos;s mine
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="gap-1">
                          <AlertCircle className="h-3 w-3" /> Unconfirmed
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <Badge variant="secondary" className="capitalize">{o.category}</Badge>
                      {o.brand && <span>{o.brand}</span>}
                      {o.color && (
                        <span className="flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: o.color }} /> {o.color}
                        </span>
                      )}
                    </p>
                    <p className="mt-1.5 text-xs text-gray-400">
                      {o._count.detections} sighting{o._count.detections === 1 ? '' : 's'}
                      {latest && <> · last {formatRelative(latest.capturedAt)}</>}
                    </p>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </AppShell>
  )
}