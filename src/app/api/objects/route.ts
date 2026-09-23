import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { objectCreateSchema } from '@/lib/schemas'
import { createObjectFromDetection, prettifyLabel } from '@/lib/analysis'
import { logError } from '@/lib/logger'

const OBJECT_SUMMARY = {
  id: true,
  name: true,
  category: true,
  color: true,
  brand: true,
  model: true,
  thumbnailUrl: true,
  confirmed: true,
  updatedAt: true,
  _count: { select: { detections: { where: { status: { not: 'REJECTED' } } } } },
  detections: {
    where: { status: { not: 'REJECTED' } },
    orderBy: { capturedAt: 'desc' },
    take: 1,
    select: {
      id: true,
      capturedAt: true,
      matchConfidence: true,
      media: { select: { thumbnailUrl: true, storeKey: true, placeName: true, id: true } },
    },
  },
} as const

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const page = Number(searchParams.get('page') ?? 1)
    const limit = Number(searchParams.get('limit') ?? 20)

    const category = searchParams.get('category')
    const q = searchParams.get('q')

    const where = { userId: user.id, ...(category ? { category } : {}) , ...(q ? { name: { contains: q } } : {}) } as Record<string, unknown>

    const [objects, total] = await Promise.all([
      prisma.object.findMany({
        where,
        select: OBJECT_SUMMARY,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.object.count({ where }),
    ])

    const categories = await prisma.object.groupBy({
      by: ['category'],
      where: { userId: user.id },
      _count: { _all: true },
    })

    return NextResponse.json({
      objects,
      categories: categories.map((c) => ({ name: c.category, count: c._count._all })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    })
  } catch (error) {
    logError('objects list', error)
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const body = await request.json().catch(() => null)
    const parsed = objectCreateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }
    const data = parsed.data

    if (data.detectionId) {
      const detection = await prisma.detection.findFirst({
        where: { id: data.detectionId, userId: user.id },
      })
      if (!detection) return NextResponse.json({ error: 'Detection not found' }, { status: 404 })
      const object = await createObjectFromDetection(prisma, detection.id, {
        name: data.name,
        thumbnailUrl: null,
        confirmed: true,
      })
      return NextResponse.json({ object }, { status: 201 })
    }

    const object = await prisma.object.create({
      data: {
        userId: user.id,
        name: data.name,
        category: data.category || 'other',
        color: data.color ?? null,
        brand: data.brand ?? null,
        model: data.model ?? null,
        description: data.description ?? null,
        confirmed: true,
        autoName: prettifyLabel(data.name),
      },
    })
    return NextResponse.json({ object }, { status: 201 })
  } catch (error) {
    logError('objects create', error)
    return handleApiError(error)
  }
}