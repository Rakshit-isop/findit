'use client'

/**
 * The object-confirmation widget (Phase 4): "Is this your item?" — lets the
 * user confirm, reject, or rename a detected object. Every action posts to
 * the confirm API and the page is refreshed so the timeline stays server-truth.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Check, X, PenLine, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export interface DetectionFeedbackProps {
  detection: {
    id: string
    label: string
    status: string
    matchConfidence: number | null
    objectId: string | null
    objectName?: string | null
  }
}

export function DetectionFeedback({ detection }: DetectionFeedbackProps) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [naming, setNaming] = useState(false)
  const [customName, setCustomName] = useState('')
  const [done, setDone] = useState('')

  const linked = detection.objectId
  const confirmed =
    detection.status === 'CONFIRMED' || detection.status === 'ASSIGNED'

  async function act(decision: 'CONFIRM' | 'REJECT' | 'RENAME', name?: string) {
    setPending(true)
    setError('')
    setDone('')
    try {
      const res = await fetch(`/api/detections/${detection.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, ...(name?.trim() ? { customName: name.trim() } : {}) }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
      setDone(decision === 'REJECT' ? 'Marked as not yours — it won’t be suggested again.' : 'Saved!')
      setNaming(false)
      setCustomName('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — your choice was not saved. Retry.')
    } finally {
      setPending(false)
    }
  }

  if (confirmed && linked) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
        <Check className="h-4 w-4 shrink-0" />
        <span>
          Your item:&nbsp;
          <Link href={`/objects/${detection.objectId}`} className="font-semibold underline-offset-2 hover:underline">
            {detection.objectName || detection.label}
          </Link>
        </span>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
      <p className="text-sm font-medium text-amber-900 dark:text-amber-200">Is this your {detection.label}?</p>
      {detection.matchConfidence != null && detection.objectName && (
        <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
          Looks a lot like “{detection.objectName}” — is it the same thing you own?
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => act('CONFIRM')} disabled={pending}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Yes, it&apos;s mine
        </Button>
        <Button size="sm" variant="ghost" onClick={() => act('REJECT')} disabled={pending}>
          <X className="h-3.5 w-3.5" />
          Not my item
        </Button>
        <Button size="sm" variant="outline" onClick={() => setNaming((n) => !n)} disabled={pending}>
          <PenLine className="h-3.5 w-3.5" />
          Give it a name
        </Button>
      </div>

      {naming && (
        <div className="mt-3 flex items-end gap-2">
          <Input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="e.g. My black headphones"
            className="h-9"
            onKeyDown={(e) => {
              if (e.key === 'Enter') act('RENAME', customName)
            }}
          />
          <Button size="sm" onClick={() => act('RENAME', customName)} disabled={pending || !customName.trim()}>
            Save
          </Button>
        </div>
      )}

      {error && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
          <RotateCcw className="h-3 w-3" /> {error}
        </p>
      )}
      {done && <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">{done}</p>}
    </div>
  )
}