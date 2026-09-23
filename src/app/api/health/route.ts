export const dynamic = 'force-dynamic'

// Lightweight reachability probe the client uses to switch Online/Offline mode.
export async function GET() {
  return Response.json({ ok: true, ts: Date.now() })
}