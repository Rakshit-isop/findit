'use client'

import { AppShell } from '@/components/app-shell'
import { SettingsClient } from '@/components/settings-client'
import { DeleteAllData } from '@/components/delete-all-data'
import { useLocalCounts } from '@/components/local-hooks'
import { exportLocalData } from '@/lib/local/db'
import { Download, User } from 'lucide-react'

export default function AccountPage() {
  const counts = useLocalCounts()

  async function exportData() {
    try {
      const data = await exportLocalData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `findit-data-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch {
      // ignore — export is best-effort
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
            <User className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">My FindIt</h1>
            <p className="text-sm text-gray-500">Everything below is stored on this device</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-3xl font-bold text-gray-900 dark:text-white">{counts.media}</p>
            <p className="text-sm text-gray-500">memories captured</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-3xl font-bold text-gray-900 dark:text-white">{counts.objects}</p>
            <p className="text-sm text-gray-500">things tracked</p>
          </div>
        </div>

        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Privacy & recognition</h2>
          <SettingsClient />
        </section>

        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Your data</h2>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={exportData}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <Download className="h-4 w-4" /> Export my data
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-400">
            Export downloads everything you&apos;ve saved as JSON. There is no server copy — photos and memories live only
            on this phone.
          </p>
        </section>

        <section className="mt-8">
          <DeleteAllData />
        </section>
      </div>
    </AppShell>
  )
}