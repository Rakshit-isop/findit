'use client'

// Connectivity awareness. The app primarily runs on this device: photos,
// memories and search never need the network. The only thing that does is the
// optional "more accurate AI" option (a stateless relay that asks Google
// Gemini). Online state is still probed via /api/health so the banner is
// honest even when Wi-Fi is up but the relay is unreachable.

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'

const ConnectivityContext = createContext<{ online: boolean; offline: boolean; unknown: boolean }>({
  online: true,
  offline: false,
  unknown: true,
})

export function useConnectivity() {
  return useContext(ConnectivityContext)
}

async function backendReachable(): Promise<boolean> {
  try {
    const res = await fetch(`/api/health?ts=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    return res.ok
  } catch {
    return false
  }
}

function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

export function ConnectivityProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<boolean>(true)

  useEffect(() => {
    const probe = async () => {
      if (typeof navigator === 'undefined' || !navigator.onLine) {
        setOnline(false)
        return
      }
      setOnline(await backendReachable())
    }
    probe()
    const interval = setInterval(probe, 15_000)
    const goOnline = () => probe()
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    registerServiceWorker()
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return (
    <ConnectivityContext.Provider value={{ online, offline: !online, unknown: false }}>
      {children}
    </ConnectivityContext.Provider>
  )
}

/** Global strip shown while the AI relay is unreachable. */
export function OfflineBanner() {
  const { offline } = useConnectivity()
  if (!offline) return null
  return (
    <div className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white">
      You&apos;re offline — your memories still work on this phone. The optional &ldquo;more accurate AI&rdquo; is paused until
      you&apos;re back online.
    </div>
  )
}