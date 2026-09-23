'use client'

/** Danger zone: permanently delete all memories and things, and erase files. */
import { useState } from 'react'
import { Trash2, Loader2, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function DeleteAllData() {
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function destroy() {
    setPending(true)
    setError('')
    try {
      const res = await fetch('/api/privacy/data', { method: 'DELETE' })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || 'Could not delete your data.')
      }
      try {
        localStorage.removeItem('findit.offline.search')
      } catch {
        // storage unavailable — nothing cached
      }
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — your data has not been deleted.')
      setPending(false)
    }
  }

  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 text-red-500" />
        <h3 className="font-semibold text-red-800 dark:text-red-200">Delete everything</h3>
      </div>
      <p className="mt-2 text-sm text-red-700 dark:text-red-300">
        Permanently erases your account&apos;s memories, things, and stored photos. This cannot be undone.
      </p>

      {!confirming ? (
        <Button variant="destructive" className="mt-4" size="sm" onClick={() => setConfirming(true)}>
          <Trash2 className="mr-1.5 h-4 w-4" /> Delete all my data
        </Button>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-red-300 bg-white p-3 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-gray-900 dark:text-red-300">
            Are you absolutely sure? This deletes every memory, thing, and photo. Type DELETE to confirm.
          </div>
          <div className="flex items-center gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && typed === 'DELETE') destroy()
              }}
              placeholder="DELETE"
              className="h-9 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            <Button variant="destructive" size="sm" onClick={destroy} disabled={pending || typed !== 'DELETE'}>
              {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />}
              Confirm delete
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setConfirming(false); setTyped(''); }} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </div>
  )
}