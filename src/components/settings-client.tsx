'use client'

import { useEffect, useState } from 'react'
import { Save, Loader2, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getSettings, saveSettings } from '@/lib/local/db'
import type { LocalSettings } from '@/lib/local/types'

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        checked ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

export function SettingsClient() {
  const [settings, setSettings] = useState<LocalSettings | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let alive = true
    getSettings().then((s) => alive && setSettings(s))
    return () => {
      alive = false
    }
  }, [])

  async function save() {
    if (!settings) return
    setPending(true)
    setMessage('')
    try {
      await saveSettings(settings)
      setMessage('Saved to this phone')
    } catch {
      setMessage('Could not save settings.')
    } finally {
      setPending(false)
    }
  }

  const rows = [
    {
      key: 'autoAnalysis' as const,
      title: 'Analyze new captures automatically',
      body: 'Describe each new photo and spot the belongings in it. Turn off to add captures without analysis.',
    },
    {
      key: 'autoMatch' as const,
      title: 'Match new captures to your things',
      body: 'Automatically recognize belongings you have confirmed before, without asking each time.',
    },
    {
      key: 'cloudProcessingEnabled' as const,
      title: 'More accurate AI (uses the internet)',
      body: 'Off by default. On, a small version of your photo is sent to a relay that asks Google Gemini to describe it — nothing is stored there and the original never leaves this phone. Off, everything runs on this device.',
    },
    {
      key: 'notificationsEnabled' as const,
      title: 'Remind me about possible matches',
      body: 'Get a prompt to confirm when a new capture looks like a thing you already own.',
    },
  ]

  if (!settings) return null

  return (
    <div className="space-y-5">
      {rows.map((row) => (
        <div key={row.key} className="flex items-start justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div>
            <p className="font-medium text-gray-900 dark:text-white">{row.title}</p>
            <p className="mt-1 text-sm text-gray-500">{row.body}</p>
          </div>
          <Toggle
            checked={settings[row.key]}
            onChange={(v) => {
              setSettings((s) => (s ? { ...s, [row.key]: v } : s))
              setMessage('')
            }}
          />
        </div>
      ))}

      <div className="flex items-center gap-3">
        <Button onClick={save} loading={pending}>
          {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save settings
        </Button>
        {message && (
          <span className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> {message}
          </span>
        )}
      </div>
    </div>
  )
}