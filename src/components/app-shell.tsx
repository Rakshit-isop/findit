import Link from 'next/link'
import { Search, Home, Package, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import { OfflineBanner } from '@/components/connectivity'

const NAV = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/find', label: 'Search', icon: Search },
  { href: '/objects', label: 'My Things', icon: Package },
  { href: '/account', label: 'Account', icon: User },
]

export async function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <OfflineBanner />
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/80 backdrop-blur dark:border-gray-800 dark:bg-gray-950/80 no-print">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
              <Search className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">FindIt</span>
          </Link>

          <nav className="flex items-center gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  'hover:bg-gray-100 dark:hover:bg-gray-800'
                )}
              >
                <item.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  )
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white', className)}>
      <Search className="h-4 w-4" />
    </span>
  )
}