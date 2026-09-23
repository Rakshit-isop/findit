import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import bcrypt from 'bcryptjs'
import { registerSchema } from '@/lib/schemas'
import { ensureSettings } from '@/lib/analysis'
import { logError } from '@/lib/logger'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const parsed = registerSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.issues }, { status: 400 })
    }

    const { email, password, name } = parsed.data

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })
    }

    const hashedPassword = await bcrypt.hash(password, 12)
    const user = await prisma.user.create({
      data: { email, password: hashedPassword, name: name ?? null },
      select: { id: true, email: true, name: true, createdAt: true },
    })
    await ensureSettings(prisma, user.id)

    return NextResponse.json({ user }, { status: 201 })
  } catch (error) {
    logError('register', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}