'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SearchBox } from '@/components/search-box'
import { LastSightingCard } from '@/components/last-sighting-card'
import { useConnectivity } from '@/components/connectivity'
import { localSearch, saveSearchResults } from '@/lib/local-cache'
import type { LastSightingResultShape } from '@/lib/api-types'
import { SearchX, Loader2, TriangleAlert, WifiOff } from 'lucide-react'

export function FindResults({ query }: { query: string }) {
  const router = useRouter()
  const { offline } = useConnectivity()
  const [liveQuery, setLiveQuery] = useState(query)

  const [results, setResults] = useState<LastSightingResultShape[]>([])
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading')
  const offlineSearch = offline && state === 'done'
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (!query) return
    if (offline) {
      startTransition(() => {
        setResults(localSearch(query))
        setState('done')
      })
      return
    }
    const controller = new AbortController()
    fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then((r) => r.json().catch(() => ({})))
      .then((data: { results?: LastSightingResultShape[]; error?: string }) => {
        if (data.error) throw new Error(data.error)
        startTransition(() => {
          saveSearchResults(data.results ?? [])
          setResults(data.results ?? [])
          setState('done')
        })
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        startTransition(() => {
          const offlineNow = localSearch(query)
          if (offlineNow.length > 0) {
            setResults(offlineNow)
          } else {
            setError(err instanceof Error ? err.message : 'Could not search. Check your connection and try again.')
          }
          setState('done')
        })
      })
    return () => controller.abort()
  }, [query, offline])

  function refine(q: string) {
    if (!q.trim()) return
    router.push(`/find?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            refine(liveQuery)
          }}
        >
          <SearchBox
            compact
            placeholder="Refine your search…"
            autoFocus={false}
            value={liveQuery}
            onValueChange={setLiveQuery}
            onSubmit={refine}
          />
        </form>
      </div>

      {!query ? (
        <div className="rounded-2xl border border-dashed border-gray-300 py-16 text-center dark:border-gray-700">
          <SearchX className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
          <p className="mt-3 text-gray-500">Type what you&apos;re looking for, like &ldquo;my black headphones&rdquo;.</p>
        </div>
      ) : state === 'loading' || isPending ? (
        <div className="flex flex-col items-center gap-3 py-16">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
          <p className="text-sm text-gray-500">Searching your memories for &ldquo;{query}&rdquo;…</p>
        </div>
      ) : state === 'error' ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center dark:border-gray-800 dark:bg-gray-900">
          <SearchX className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
          <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">No match found</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">
            I couldn&apos;t find &ldquo;{query}&rdquo; in anything you&apos;ve captured yet. Try different words, or add a photo of
            it the next time you put it down.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-gray-500">
              {results.length} result{results.length === 1 ? '' : 's'} for &ldquo;{query}&rdquo;
            </p>
            {offlineSearch && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                <WifiOff className="h-3.5 w-3.5" /> Offline · basic search of saved results
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {results.map((r) => (
              <LastSightingCard key={`${r.kind}-${r.id}`} result={r} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}