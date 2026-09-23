import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { ensureSettings } from '@/lib/analysis'
import { settingsSchema } from '@/lib/schemas'
import { logError } from '@/lib/logger'

export async function GET() {
  try {
    const user = await requireUser()
    const settings = await ensureSettings(prisma, user.id)
    return NextResponse.json({ settings })
  } catch (error) {
    logError('settings get', error)
    return handleApiError(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const body = await request.json().catch(() => null)
    const parsed = settingsSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }
    const settings = await ensureSettings(prisma, user.id)
    const updated = await prisma.settings.update({
      where: { id: settings.id },
      data: parsed.data,
    })
    return NextResponse.json({ settings: updated })
  } catch (error) {
    logError('settings update', error)
    return handleApiError(error)
  }
}