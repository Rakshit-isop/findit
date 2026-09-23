import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { objectUpdateSchema } from '@/lib/schemas'
import { objectHistory } from '@/lib/search'
import { recomputeObjectEmbedding } from '@/lib/analysis'
import { logError } from '@/lib/logger'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const object = await prisma.object.findFirst({
      where: { id, userId: user.id },
      include: {
        detections: {
          where: { status: { not: 'REJECTED' } },
          orderBy: { capturedAt: 'desc' },
          include: { media: { select: { id: true, thumbnailKey: true, storeKey: true, placeName: true } } },
        },
        confirmations: true,
      },
    })
    if (!object) return NextResponse.json({ error: 'Object not found' }, { status: 404 })

    const history = await objectHistory(prisma, user.id, object.id)

    const pending = await prisma.detection.findMany({
      where: { userId: user.id, objectId: null, status: 'UNCONFIRMED' },
      orderBy: { capturedAt: 'desc' },
      take: 20,
      include: { media: { select: { id: true, thumbnailKey: true, storeKey: true, placeName: true } } },
    })

    return NextResponse.json({ object, history, pending })
  } catch (error) {
    logError('object get', error)
    return handleApiError(error)
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const body = await request.json().catch(() => null)
    const parsed = objectUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }

    const existing = await prisma.object.findFirst({ where: { id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Object not found' }, { status: 404 })

    const updates = { ...parsed.data }
    delete updates.detectionId
    const object = await prisma.object.update({
      where: { id: existing.id },
      data: {
        ...updates,
        embeddingModel: updates.name && updates.name !== existing.name ? existing.embeddingModel : existing.embeddingModel,
      },
    })

    if (updates.name && updates.name !== existing.name) {
      await recomputeObjectEmbedding(prisma, object.id)
    }

    return NextResponse.json({ object })
  } catch (error) {
    logError('object update', error)
    return handleApiError(error)
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const existing = await prisma.object.findFirst({ where: { id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Object not found' }, { status: 404 })
    await prisma.object.delete({ where: { id: existing.id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    logError('object delete', error)
    return handleApiError(error)
  }
}