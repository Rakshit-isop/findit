'use client'

// Online/Offline mode detection. The app never decides based on
// `navigator.onLine` alone — it also checks that the backend actually answers
// (`/api/health`), so "Wi-Fi is up but the server is down" still counts as
// offline mode. Offline = view/search your already-saved data; capture and
// cloud AI are disabled (they need the backend).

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

/** Global strip shown whenever the app is in Offline Mode. */
export function OfflineBanner() {
  const { offline } = useConnectivity()
  if (!offline) return null
  return (
    <div className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white">
      You&apos;re offline — showing your saved memories only. Capture, uploads, and AI are paused until you&apos;re back
      online.
    </div>
  )
}