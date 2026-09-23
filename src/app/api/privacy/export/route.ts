import { NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { exportUserData } from '@/lib/privacy'
import { logError } from '@/lib/logger'

export async function GET() {
  try {
    const user = await requireUser()
    const data = await exportUserData(prisma, user.id)
    const json = JSON.stringify(data, null, 2)
    const fileName = `findit-export-${new Date().toISOString().slice(0, 10)}.json`
    return new NextResponse(json, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    })
  } catch (error) {
    logError('export', error)
    return handleApiError(error)
  }
}