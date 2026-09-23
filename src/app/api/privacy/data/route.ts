import { NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/security'
import { prisma } from '@/lib/prisma'
import { deleteAllUserData } from '@/lib/privacy'
import { logError } from '@/lib/logger'

/** Permanently deletes ALL memories, objects and related user content. */
export async function DELETE() {
  try {
    const user = await requireUser()
    await deleteAllUserData(prisma, user.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    logError('delete-all', error)
    return handleApiError(error)
  }
}