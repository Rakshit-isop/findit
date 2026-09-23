'use client'

/** Rename or delete a tracked thing. Deleting is guarded by an explicit confirm. */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2, Loader2, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ObjectActions({ objectId, name }: { objectId: string; name: string }) {
  const router = useRouter()
  const [naming, setNaming] = useState(false)
  const [value, setValue] = useState(name)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function rename() {
    if (!value.trim() || value.trim() === name) {
      setNaming(false)
      return
    }
    setPending(true)
    setError('')
    try {
      const res = await fetch(`/api/objects/${objectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: value.trim() }),
      })
      if (!res.ok) throw new Error('Could not rename it.')
      setNaming(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — try again.')
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${name}” and forget every memory of it? This cannot be undone.`)) return
    setPending(true)
    setError('')
    try {
      const res = await fetch(`/api/objects/${objectId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Could not delete it.')
      router.push('/objects')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error — try again.')
      setPending(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {naming ? (
        <div className="flex items-end gap-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-9 w-52" autoFocus
            onKeyDown={(e) => e.key === 'Enter' && rename()} />
          <Button size="sm" onClick={rename} disabled={pending || !value.trim()}>
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setNaming(false)} disabled={pending}>
            Cancel
          </Button>
        </div>
      ) : (
        <>
          <Button size="sm" variant="outline" onClick={() => setNaming(true)} disabled={pending}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Rename
          </Button>
          <Button size="sm" variant="destructive" onClick={remove} disabled={pending}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Forget
          </Button>
        </>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}