// FindIt service worker — offline support.
//   - images (/uploads/* and /_next/image optimize) are stale-while-revalidate
//   - pages (navigations) are network-first with a cached fallback, so a page
//     you visited while online is still viewable offline with its last data
const CACHE = 'findit-v1'
const UPLOADS = /^\/uploads\//
const IMAGE_OPT = /^\/_next\/image/

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (UPLOADS.test(url.pathname) || IMAGE_OPT.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req))
    return
  }

  if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(req))
  }
})

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(request)
  const network = fetch(request, { cache: 'no-store' })
    .then(async (res) => {
      if (res && res.ok) cache.put(request, res.clone())
      return res
    })
    .catch(() => cached)
  return cached || network
}

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(request)
    if (res && res.ok) cache.put(request, res.clone())
    return res
  } catch {
    const hit = await cache.match(request, { ignoreSearch: true })
    if (hit) return hit
    const dashboard = await cache.match('/dashboard', { ignoreSearch: true })
    if (dashboard) return dashboard
    return new Response(
      'You are offline and this memory has not been saved to this device yet.',
      { status: 503, headers: { 'Content-Type': 'text/plain' } },
    )
  }
}