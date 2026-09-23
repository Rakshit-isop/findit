// Runtime smoke harness: exercises the full user flow against a running
// production server (next start). Run with: node scripts/smoke-runtime.mjs [baseUrl]
// Exits non-zero on any failed check.

const BASE = process.argv[2] || 'http://localhost:3000'

let failures = 0
const ok = (name, cond, extra) => {
  const mark = cond ? 'PASS' : 'FAIL'
  if (!cond) failures++
  console.log(`[${mark}] ${name}${extra ? ` -> ${extra}` : ''}`)
}

function jarFrom(res) {
  const jar = new Map()
  const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  for (const header of raw) {
    const [pair] = header.split(';')
    const idx = pair.indexOf('=')
    if (idx < 0) continue
    jar.set(pair.slice(0, idx).trim(), decodeURIComponent(pair.slice(idx + 1).trim()))
  }
  return jar
}

const merge = (target, ...sources) => {
  for (const s of sources) for (const [k, v] of s) target.set(k, v)
  return target
}

const cookieHeader = (jar) => [...jar.entries()].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ')

async function main() {
  const anon = { redirect: 'manual' }

  // 1. Unauthorized access is rejected
  const unauth = await fetch(`${BASE}/api/search?q=test`, anon)
  ok('anonymos search returns 401', unauth.status === 401, `status=${unauth.status}`)

  // 2. CSRF + register
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`, anon)
  const jar0 = jarFrom(csrfRes)
  const csrf = (await csrfRes.json()).csrfToken
  ok('csrf token issued', typeof csrf === 'string' && csrf.length > 10)

  const email = `smoke-runtime-${Date.now()}@example.com`
  const register = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'runtimeSmoke123!', name: 'Runtime Smoke' }),
  })
  ok('register creates user', register.status === 201, `status=${register.status}`)

  // 3. Credentials sign-in
  const login = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: cookieHeader(jar0),
      origin: BASE,
    },
    body: new URLSearchParams({
      csrfToken: csrf,
      email,
      password: 'runtimeSmoke123!',
      callbackUrl: `${BASE}/dashboard`,
      json: 'true',
    }),
  })
  const jar = merge(new Map(jar0), jarFrom(login))
  const sessionToken = [...jar.keys()].find((k) => k.includes('session-token'))
  ok('sign-in sets session cookie', login.status === 302 && !!sessionToken, `status=${login.status} loc=${login.headers.get('location')}`)

  const authed = { redirect: 'manual', headers: { cookie: cookieHeader(jar) } }

  // 4. Authenticated page render
  const dash = await fetch(`${BASE}/dashboard`, authed)
  ok('dashboard renders for signed-in user', dash.status === 200, `status=${dash.status}`)

  // 5. Capture + analyze (media upload)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const form = new FormData()
  form.set('file', new Blob([png], { type: 'image/png' }), 'sample-1x1.png')
  form.set('meta', JSON.stringify({ type: 'PHOTO' }))
  const upload = await fetch(`${BASE}/api/media`, { method: 'POST', headers: { cookie: cookieHeader(jar) }, body: form })
  let media
  try {
    const body = await upload.json()
    media = body.media
    ok('capture upload + analysis', upload.status === 201 && media?.id, `status=${upload.status} state=${media?.analysisStatus ?? 'n/a'}`)
    ok('local detector produced detections', Array.isArray(media?.detections) && media.detections.length > 0, `count=${media?.detections?.length}`)
  } catch {
    ok('capture upload + analysis', false, `status=${upload.status}`)
  }
  if (!media?.id) { console.log('Aborting: no media created'); process.exit(1) }

  const detection = media.detections[0]
  ok('detection has label + confidence', !!detection?.label && detection.confidence > 0, `label=${detection?.label} conf=${detection?.confidence}`)

  // 6. Confirm detection -> object created
  const confirm = await fetch(`${BASE}/api/detections/${detection.id}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieHeader(jar) },
    body: JSON.stringify({ decision: 'CONFIRM' }),
  })
  const confirmed = await confirm.json()
  ok('confirm detection creates object', confirm.status === 200 && !!confirmed.detection?.object?.id, `status=${confirm.status} object=${confirmed.detection?.object?.id}`)

  // 7. Search finds it
  const query = detection.label.split(' ')[0] || 'item'
  const search = await fetch(`${BASE}/api/search?q=${encodeURIComponent(query)}`, authed)
  const searchBody = await search.json()
  ok('search returns result', search.status === 200 && Array.isArray(searchBody.results) && searchBody.results.length > 0, `status=${search.status} hits=${searchBody.results?.length}`)

  // 8. Settings round-trip
  const patch = await fetch(`${BASE}/api/settings`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: cookieHeader(jar) },
    body: JSON.stringify({ autoAnalysis: false, notificationsEnabled: false }),
  })
  const settings = await patch.json()
  ok('settings PATCH applies', patch.status === 200 && settings.settings?.autoAnalysis === false, `status=${patch.status}`)

  // 9. Export
  const exportRes = await fetch(`${BASE}/api/privacy/export`, authed)
  const exported = await exportRes.json()
  ok('export includes media', exportRes.status === 200 && Array.isArray(exported.media) && exported.media.length >= 1, `status=${exportRes.status} media=${exported.media?.length}`)

  // 10. Delete everything
  const del = await fetch(`${BASE}/api/privacy/data`, { method: 'DELETE', headers: { cookie: cookieHeader(jar) } })
  ok('delete-all returns 200', del.status === 200, `status=${del.status}`)

  const after = await fetch(`${BASE}/api/search?q=${encodeURIComponent(query)}`, authed)
  const afterBody = await after.json()
  ok('search empty after delete', Array.isArray(afterBody.results) && afterBody.results.length === 0, `hits=${afterBody.results?.length}`)

  const afterMedia = await fetch(`${BASE}/api/media`, authed)
  const afterMediaBody = await afterMedia.json()
  ok('media list empty after delete', Array.isArray(afterMediaBody.media) && afterMediaBody.media.length === 0, `count=${afterMediaBody.media?.length}`)

  // 11. Uploaded file removed from disk? (check via next-image op-list is impractical here; rely on export count)
  console.log(`\nSmoke run finished: ${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} FAILURE(S)`} (user ${email})`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('Smoke harness crashed:', e)
  process.exit(1)
})