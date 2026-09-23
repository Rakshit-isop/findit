import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/security'
import { ensureSettings } from '@/lib/analysis'
import { AppShell } from '@/components/app-shell'
import { SettingsClient } from '@/components/settings-client'
import { DeleteAllData } from '@/components/delete-all-data'
import { Download, LogOut, User } from 'lucide-react'
import Link from 'next/link'

export default async function AccountPage() {
  const user = await requireUser()
  const settings = await ensureSettings(prisma, user.id)
  const counts = await prisma.$transaction([
    prisma.media.count({ where: { userId: user.id } }),
    prisma.object.count({ where: { userId: user.id } }),
  ])

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
            <User className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
              {user.name || 'Your account'}
            </h1>
            <p className="text-sm text-gray-500">{user.email}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-3xl font-bold text-gray-900 dark:text-white">{counts[0]}</p>
            <p className="text-sm text-gray-500">memories captured</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-3xl font-bold text-gray-900 dark:text-white">{counts[1]}</p>
            <p className="text-sm text-gray-500">things tracked</p>
          </div>
        </div>

        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Privacy & recognition</h2>
          <SettingsClient
            initial={{
              id: settings.id,
              autoAnalysis: settings.autoAnalysis,
              autoMatch: settings.autoMatch,
              cloudProcessingEnabled: settings.cloudProcessingEnabled,
              notificationsEnabled: settings.notificationsEnabled,
            }}
          />
        </section>

        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Your data</h2>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/api/privacy/export"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <Download className="h-4 w-4" /> Export my data
            </Link>
            <Link
              href="/api/auth/signout"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </Link>
          </div>
          <p className="mt-2 text-xs text-gray-400">
            Export downloads everything you&apos;ve saved as JSON. Deleted data, including uploaded photos, is removed
            from our storage too.
          </p>
        </section>

        <section className="mt-8">
          <DeleteAllData />
        </section>
      </div>
    </AppShell>
  )
}