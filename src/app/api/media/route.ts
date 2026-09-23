import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { mediaCreateSchema, paginationSchema } from '@/lib/schemas'
import { ingestMedia } from '@/lib/media-service'
import { assertSafeMime, assertSafeSize, StorageError } from '@/lib/storage'
import { logError } from '@/lib/logger'

const INCLUDE = {
  detections: {
    orderBy: { confidence: 'desc' as const },
    include: { object: { select: { id: true, name: true, confirmed: true } } },
  },
  location: true,
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const parsed = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
    })
    const { page, limit } = parsed.success ? parsed.data : { page: 1, limit: 20 }

    const [media, total] = await Promise.all([
      prisma.media.findMany({
        where: { userId: user.id },
        include: INCLUDE,
        orderBy: { capturedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.media.count({ where: { userId: user.id } }),
    ])

    return NextResponse.json({
      media,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    })
  } catch (error) {
    logError('media list', error)
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  let user
  try {
    user = await requireUser()
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'A file is required' }, { status: 400 })
    }

    try {
      assertSafeMime(file.type)
      assertSafeSize(file.size)
    } catch (e) {
      if (e instanceof StorageError) {
        return NextResponse.json({ error: e.message }, { status: 400 })
      }
      throw e
    }

    const metaRaw = formData.get('meta')
    let meta: Record<string, unknown> = {}
    if (typeof metaRaw === 'string' && metaRaw.trim()) {
      try {
        meta = JSON.parse(metaRaw) as Record<string, unknown>
      } catch {
        return NextResponse.json({ error: 'Invalid meta JSON' }, { status: 400 })
      }
    }

    const parsed = mediaCreateSchema.safeParse(meta)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }
    const data = parsed.data

    // Optionally video poster frame.
    let poster: Awaited<ReturnType<typeof fileToUpload>> | null = null
    const posterFile = formData.get('poster')
    if (posterFile instanceof File && posterFile.size > 0) {
      try {
        assertSafeMime(posterFile.type)
        assertSafeSize(posterFile.size)
      } catch {
        return NextResponse.json({ error: 'Invalid poster file' }, { status: 400 })
      }
      poster = await fileToUpload(posterFile)
    }

    const media = await ingestMedia(prisma, user.id, {
      type: data.type,
      file: await fileToUpload(file),
      poster,
      capturedAt: data.capturedAt,
      caption: data.caption,
      placeName: data.placeName,
      latitude: data.latitude,
      longitude: data.longitude,
      locationName: data.locationName,
      durationMs: data.durationMs ?? null,
      skipAnalysis: data.skipAnalysis,
    })

    return NextResponse.json({ media }, { status: 201 })
  } catch (error) {
    logError('media create', error)
    return handleApiError(error)
  }
}

async function fileToUpload(file: File) {
  return {
    name: file.name || (file.type.startsWith('video/') ? 'video' : 'photo'),
    mimeType: file.type,
    sizeBytes: file.size,
    buffer: Buffer.from(await file.arrayBuffer()),
  }
}