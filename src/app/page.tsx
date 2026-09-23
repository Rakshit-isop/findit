import Link from 'next/link'
import { auth } from '@/lib/auth'
import { Search, Camera, Brain, MapPin, ShieldCheck } from 'lucide-react'

export default async function Home() {
  const session = await auth()

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
            <Search className="h-5 w-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">FindIt</span>
        </div>
        <nav className="flex items-center gap-3">
          {session?.user ? (
            <Link
              href="/dashboard"
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Open FindIt
            </Link>
          ) : (
            <>
              <Link href="/auth/signin" className="text-sm font-medium text-gray-600 transition hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                Sign in
              </Link>
              <Link
                href="/auth/register"
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Hero */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-6xl">
              Never lose track of your{' '}
              <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">stuff</span>{' '}
              again.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-gray-600 dark:text-gray-300">
              Snap a photo of your belongings where you put them. Later, just ask —
              <em className="font-semibold not-italic text-gray-900 dark:text-white"> &ldquo;where are my black headphones?&rdquo;</em> —
              and FindIt points you to the last place you saw them.
            </p>
            <div className="mt-8 flex items-center justify-center gap-3">
              {session?.user ? (
                <Link
                  href="/dashboard"
                  className="rounded-2xl bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
                >
                  Go to my dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/auth/register"
                    className="rounded-2xl bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
                  >
                    Start remembering — free
                  </Link>
                  <Link
                    href="/auth/signin"
                    className="rounded-2xl border border-gray-300 px-6 py-3 text-base font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-10">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Camera,
                step: '1',
                title: 'Capture',
                body: 'Take a photo or short video wherever you put something down — your desk, your bag, the kitchen counter.',
              },
              {
                icon: Brain,
                step: '2',
                title: 'FindIt remembers',
                body: 'Photos are analyzed privately to spot and describe the belongings in them, and where they were captured.',
              },
              {
                icon: MapPin,
                step: '3',
                title: 'Ask &amp; find',
                body: 'Ask in plain language. FindIt shows the last place it saw that thing, with the evidence photo highlighted.',
              },
            ].map((f) => (
              <div
                key={f.step}
                className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                    <f.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Step {f.step}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-gray-900 dark:text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy */}
        <section className="py-14">
          <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
            <ShieldCheck className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" />
            <h2 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">Your things, your data</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              Every memory is owned by you and invisible to everyone else. Captures are analyzed locally by default;
              cloud processing is off unless you switch it on. Export or delete everything you&apos;ve saved, any time.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 py-8 dark:border-gray-800">
        <p className="text-center text-sm text-gray-400">FindIt · remember everything you own</p>
      </footer>
    </div>
  )
}