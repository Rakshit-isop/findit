// Runtime smoke harness for the single-owner (no sign-in) FindIt backend.
// Run against a running production server: node scripts/smoke-runtime.mjs [baseUrl]
// Exits non-zero on any failed check. NOTE: deletes all data as its last step.

const BASE = process.argv[2] || 'http://localhost:3000'

let failures = 0
const ok = (name, cond, extra) => {
  const mark = cond ? 'PASS' : 'FAIL'
  if (!cond) failures++
  console.log(`[${mark}] ${name}${extra ? ` -> ${extra}` : ''}`)
}

async function json(res) {
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body }
}

async function main() {
  // 1. Health endpoint (connectivity probe)
  const health = await fetch(`${BASE}/api/health?ts=${Date.now()}`)
  ok('health probe answers', health.status === 200, `status=${health.status}`)

  // 2. Capture + analyze (media upload)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const form = new FormData()
  form.set('file', new Blob([png], { type: 'image/png' }), 'sample-1x1.png')
  form.set('meta', JSON.stringify({ type: 'PHOTO' }))
  const { status: uploadStatus, body: uploadBody } = await json(await fetch(`${BASE}/api/media`, { method: 'POST', body: form }))
  const media = uploadBody.media
  ok('capture upload + analysis', uploadStatus === 201 && !!media?.id, `status=${uploadStatus} state=${media?.analysisStatus ?? 'n/a'}`)
  ok('local detector produced detections', Array.isArray(media?.detections) && media.detections.length > 0, `count=${media?.detections?.length}`)

  const detection = media.detections[0]
  ok('detection has label + confidence', !!detection?.label && detection.confidence > 0, `label=${detection?.label} conf=${detection?.confidence}`)

  // 3. Confirm detection -> object created
  const { status: confirmStatus, body: confirmed } = await json(
    await fetch(`${BASE}/api/detections/${detection.id}/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'CONFIRM' }),
    }),
  )
  ok('confirm detection creates object', confirmStatus === 200 && !!confirmed.detection?.object?.id, `status=${confirmStatus}`)

  // 4. Search finds it
  const query = detection.label.split(' ')[0] || 'item'
  const { status: searchStatus, body: searchBody } = await json(await fetch(`${BASE}/api/search?q=${encodeURIComponent(query)}`))
  ok('search returns result', searchStatus === 200 && Array.isArray(searchBody.results) && searchBody.results.length > 0, `hits=${searchBody.results?.length}`)

  // 5. Dashboard data (note: this also seeds the offline search cache in the browser, not tested here)
  const { status: dashStatus } = await json(await fetch(`${BASE}/dashboard`))
  ok('dashboard renders', dashStatus === 200, `status=${dashStatus}`)

  // 6. Settings round-trip
  const { status: patchStatus, body: settings } = await json(
    await fetch(`${BASE}/api/settings`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ autoAnalysis: false, notificationsEnabled: false }),
    }),
  )
  ok('settings PATCH applies', patchStatus === 200 && settings.settings?.autoAnalysis === false, `status=${patchStatus}`)

  // 7. Export
  const { status: exportStatus, body: exported } = await json(await fetch(`${BASE}/api/privacy/export`))
  ok('export includes media', exportStatus === 200 && Array.isArray(exported.media) && exported.media.length >= 1, `media=${exported.media?.length}`)

  // 8. Delete everything
  const { status: delStatus } = await json(await fetch(`${BASE}/api/privacy/data`, { method: 'DELETE' }))
  ok('delete-all returns 200', delStatus === 200, `status=${delStatus}`)

  const { status: afterStatus, body: afterBody } = await json(await fetch(`${BASE}/api/search?q=${encodeURIComponent(query)}`))
  ok('search empty after delete', afterStatus === 200 && Array.isArray(afterBody.results) && afterBody.results.length === 0, `hits=${afterBody.results?.length}`)

  const { body: afterMedia } = await json(await fetch(`${BASE}/api/media`))
  ok('media list empty after delete', Array.isArray(afterMedia.media) && afterMedia.media.length === 0, `count=${afterMedia.media?.length}`)

  console.log(`\nSmoke run finished: ${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} FAILURE(S)`}`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('Smoke harness crashed:', e)
  process.exit(1)
})