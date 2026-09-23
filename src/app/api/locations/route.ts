import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { logError } from '@/lib/logger'

const locationSchema = z.object({
  name: z.string().min(1).max(200),
  kind: z.string().max(50).default('OTHER'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  address: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
})

export async function GET() {
  try {
    const user = await requireUser()
    const locations = await prisma.location.findMany({
      where: { userId: user.id },
      include: { _count: { select: { medias: true } } },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json({ locations })
  } catch (error) {
    logError('locations list', error)
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const body = await request.json().catch(() => null)
    const parsed = locationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }
    const data = parsed.data

    const location = await prisma.location.upsert({
      where: { userId_name: { userId: user.id, name: data.name } },
      update: data,
      create: { userId: user.id, ...data },
    })
    return NextResponse.json({ location }, { status: 201 })
  } catch (error) {
    logError('locations create', error)
    return handleApiError(error)
  }
}