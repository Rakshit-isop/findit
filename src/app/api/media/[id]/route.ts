import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { deleteMedia } from '@/lib/privacy'
import { z } from 'zod'
import { logError } from '@/lib/logger'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const media = await prisma.media.findFirst({
      where: { id, userId: user.id },
      include: {
        detections: {
          orderBy: { confidence: 'desc' },
          include: { object: { select: { id: true, name: true } }, confirmation: true },
        },
        location: true,
      },
    })
    if (!media) return NextResponse.json({ error: 'Media not found' }, { status: 404 })

    return NextResponse.json({ media })
  } catch (error) {
    logError('media get', error)
    return handleApiError(error)
  }
}

const updateMediaSchema = z.object({
  caption: z.string().max(500).nullable().optional(),
  placeName: z.string().max(200).nullable().optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const body = await request.json().catch(() => null)
    const parsed = updateMediaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }

    const existing = await prisma.media.findFirst({ where: { id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Media not found' }, { status: 404 })

    const media = await prisma.media.update({ where: { id: existing.id }, data: parsed.data })
    return NextResponse.json({ media })
  } catch (error) {
    logError('media update', error)
    return handleApiError(error)
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const deleted = await deleteMedia(prisma, user.id, id)
    if (!deleted) return NextResponse.json({ error: 'Media not found' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError('media delete', error)
    return handleApiError(error)
  }
}