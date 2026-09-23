import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { findLastSightings } from '@/lib/search'
import { logError } from '@/lib/logger'

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const q = searchParams.get('q')?.trim() ?? ''
    const limit = Number(searchParams.get('limit') ?? 20)

    if (!q) return NextResponse.json({ results: [] })

    const results = await findLastSightings(prisma, user.id, q, { limit })
    return NextResponse.json({ query: q, results })
  } catch (error) {
    logError('search', error)
    return handleApiError(error)
  }
}