'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ObjectCreate() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('other')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!name.trim()) return
    setPending(true)
    setError('')
    try {
      const res = await fetch('/api/objects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), category }),
      })
      const data = (await res.json().catch(() => ({}))) as { object?: { id: string }; error?: string }
      if (!res.ok || !data.object) throw new Error(data.error || 'Could not add the thing.')
      setOpen(false)
      setName('')
      router.push(`/objects/${data.object.id}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      {!open ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" /> Add a thing
        </Button>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">Track a new thing</p>
            <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. My blue wallet" className="sm:flex-1" />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              {['audio', 'phone', 'wallet', 'keys', 'bag', 'glasses', 'watch', 'laptop', 'charger', 'book', 'bottle', 'remote', 'shoes', 'toy', 'document', 'other'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <Button onClick={submit} disabled={pending || !name.trim()}>
              Add
            </Button>
          </div>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  )
}