'use client'

import { useRouter } from 'next/navigation'
import { useState, FormEvent } from 'react'
import { Search } from 'lucide-react'

const SUGGESTIONS = ['my headphones', 'wallet', 'AirPods', 'keys', 'blue backpack', 'charger']

export function SearchBox({
  autoFocus = false,
  compact = false,
  placeholder = 'What are you looking for?',
  value,
  onValueChange,
  onSubmit,
}: {
  autoFocus?: boolean
  compact?: boolean
  placeholder?: string
  value?: string
  onValueChange?: (v: string) => void
  onSubmit?: (q: string) => void
}) {
  const router = useRouter()
  const [inner, setInner] = useState('')
  const current = value ?? inner

  function submit(e: FormEvent) {
    e.preventDefault()
    const q = current.trim()
    if (!q) return
    if (onSubmit) return onSubmit(q)
    router.push(`/find?q=${encodeURIComponent(q)}`)
  }

  return (
    <div className={compact ? '' : 'w-full'}>
      <form onSubmit={submit} className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
        <input
          value={current}
          onChange={(e) => onValueChange ? onValueChange(e.target.value) : setInner(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={
            compact
              ? 'h-11 w-full rounded-full border border-gray-200 bg-white pl-12 pr-24 text-sm shadow-sm outline-none ring-blue-500/30 focus:border-blue-400 focus:ring-2 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100'
              : 'h-14 w-full rounded-2xl border border-gray-200 bg-white pl-12 pr-28 text-base shadow-sm outline-none ring-blue-500/30 focus:border-blue-400 focus:ring-2 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100'
          }
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Find it
        </button>
      </form>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400 dark:text-gray-500">Try:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                const v = s
                if (onValueChange) onValueChange(v)
                if (onSubmit) return onSubmit(v)
                router.push(`/find?q=${encodeURIComponent(v)}`)
              }}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-600 hover:border-blue-400 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}