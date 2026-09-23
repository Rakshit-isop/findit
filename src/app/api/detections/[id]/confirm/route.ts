import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { confirmSchema } from '@/lib/schemas'
import { confirmDetection } from '@/lib/analysis'
import { logError } from '@/lib/logger'

/**
 * Applies a user decision to a detection: "This is my item" (CONFIRM),
 * "Not my item" (REJECT), or "This is my {custom name}" (ASSIGN/RENAME).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const body = await request.json().catch(() => null)
    const parsed = confirmSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }

    const detection = await prisma.detection.findFirst({ where: { id, userId: user.id } })
    if (!detection) return NextResponse.json({ error: 'Detection not found' }, { status: 404 })

    const result = await confirmDetection(prisma, user.id, id, {
      decision: parsed.data.decision,
      customName: parsed.data.customName,
    })

    if (!result.ok) return NextResponse.json({ error: 'Detection not found' }, { status: 404 })

    const updated = await prisma.detection.findUnique({
      where: { id },
      include: { object: { select: { id: true, name: true } }, confirmation: true },
    })
    return NextResponse.json({ detection: updated })
  } catch (error) {
    logError('detection confirm', error)
    return handleApiError(error)
  }
}