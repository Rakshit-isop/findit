import Link from 'next/link'
import Image from 'next/image'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { AppShell } from '@/components/app-shell'
import { SearchBox } from '@/components/search-box'
import { formatRelative } from '@/lib/wording'
import { mediaUrl } from '@/lib/media-url'
import { Camera, Package, Plus } from 'lucide-react'

export default async function DashboardPage() {
  const session = await auth()
  const userId = session?.user?.id
  const firstName = session?.user?.name?.split(' ')[0]

  const [recentMedia, objects] = userId
    ? await Promise.all([
        prisma.media.findMany({
          where: { userId },
          orderBy: { capturedAt: 'desc' },
          take: 6,
          select: { id: true, type: true, thumbnailKey: true, placeName: true, capturedAt: true, analysisState: true },
        }),
        prisma.object.findMany({
          where: { userId },
          orderBy: { updatedAt: 'desc' },
          take: 8,
          select: {
            id: true,
            name: true,
            category: true,
            color: true,
            thumbnailUrl: true,
            _count: { select: { detections: { where: { status: { not: 'REJECTED' } } } } },
            detections: {
              where: { status: { not: 'REJECTED' } },
              orderBy: { capturedAt: 'desc' },
              take: 1,
              select: { media: { select: { thumbnailKey: true } } },
            },
          },
        }),
      ])
    : [[], []]

  return (
    <AppShell>
      <div className="flex flex-col gap-8">
        {/* Search hero */}
        <section className="mx-auto w-full max-w-2xl pt-4 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            {firstName ? `Hi ${firstName},` : 'Welcome back,'} what are you looking for?
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">Ask in plain language — FindIt shows the last place it saw it.</p>
          <div className="mt-5">
            <SearchBox autoFocus />
          </div>
        </section>

        {/* Action cards */}
        <section className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/capture"
            className="group flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Camera className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">Add a memory</p>
                <p className="text-sm text-gray-500">Photograph where you put something</p>
              </div>
            </div>
            <Plus className="h-5 w-5 text-gray-300 transition group-hover:text-blue-500" />
          </Link>
          <Link
            href="/objects"
            className="group flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600 text-white">
                <Package className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">My things</p>
                <p className="text-sm text-gray-500">
                  {objects.length === 0 ? 'Memories you have confirmed' : `${objects.length} thing${objects.length === 1 ? '' : 's'} you are tracking`}
                </p>
              </div>
            </div>
            <Plus className="h-5 w-5 text-gray-300 transition group-hover:text-violet-500" />
          </Link>
        </section>

        {recentMedia.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <section>
              <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Recently remembered</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {recentMedia.map((m) => (
                  <Link
                    key={m.id}
                    href={`/memory/${m.id}`}
                    className="group overflow-hidden rounded-2xl border border-gray-200 bg-white transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                      {m.thumbnailKey ? (
                        <Image
                          src={mediaUrl(m.thumbnailKey) ?? ''}
                          alt="Memory thumbnail"
                          fill
                          sizes="(max-width: 640px) 50vw, 33vw"
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-gray-400">No preview</div>
                      )}
                      {m.analysisState === 'PROCESSING' && (
                        <span className="absolute left-2 top-2 animate-pulse rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Analyzing…
                        </span>
                      )}
                      {m.analysisState === 'FAILED' && (
                        <span className="absolute left-2 top-2 rounded-full bg-red-500/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Analysis failed
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-xs text-gray-500">{formatRelative(m.capturedAt)}</p>
                      {m.placeName && <p className="mt-0.5 truncate text-sm font-medium text-gray-900 dark:text-white">{m.placeName}</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            {objects.length > 0 && (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">My things</h2>
                  <Link href="/objects" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                    View all
                  </Link>
                </div>
                <div className="flex flex-wrap gap-3">
                  {objects.map((o) => (
                    <Link
                      key={o.id}
                      href={`/objects/${o.id}`}
                      className="flex items-center gap-2.5 rounded-full border border-gray-200 bg-white py-1.5 pl-1.5 pr-4 transition hover:border-blue-400 dark:border-gray-800 dark:bg-gray-900"
                    >
                      {o.detections[0]?.media.thumbnailKey ? (
                        <Image src={mediaUrl(o.detections[0].media.thumbnailKey) ?? ''} alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-[10px] font-bold uppercase text-gray-500 dark:bg-gray-800">
                          {(o.name[0] ?? '?').toUpperCase()}
                        </span>
                      )}
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{o.name}</span>
                      <span className="text-xs text-gray-400">
                        {o._count.detections} sighting{o._count.detections === 1 ? '' : 's'}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  )
}

function EmptyState() {
  return (
    <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center dark:border-gray-700 dark:bg-gray-900">
      <Camera className="mx-auto h-12 w-12 text-gray-300 dark:text-gray-600" />
      <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">You haven&apos;t remembered anything yet</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">
        Take your first photo and FindIt will start learning where your things live. The more you capture, the smarter &ldquo;where is my…?&rdquo; becomes.
      </p>
      <Link
        href="/capture"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
      >
        <Camera className="h-4 w-4" /> Take your first memory
      </Link>
    </section>
  )
}