import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { logError } from '@/lib/logger'

export async function GET() {
  try {
    const user = await requireUser()
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    const unread = await prisma.notification.count({ where: { userId: user.id, read: false } })
    return NextResponse.json({ notifications, unread })
  } catch (error) {
    logError('notifications list', error)
    return handleApiError(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const body = await request.json().catch(() => null)
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === 'string') : []
    if (body?.all === true) {
      await prisma.notification.updateMany({ where: { userId: user.id }, data: { read: true } })
      return NextResponse.json({ success: true })
    }
    if (ids.length === 0) return NextResponse.json({ success: true })
    await prisma.notification.updateMany({ where: { userId: user.id, id: { in: ids } }, data: { read: true } })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError('notifications update', error)
    return handleApiError(error)
  }
}