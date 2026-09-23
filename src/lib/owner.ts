// Single-owner mode. FindIt runs as one personal app: there are no accounts
// or sign-in. Every request acts as the app owner. The owner record is lazily
// created on first use so a fresh install starts with an empty memory.

import { prisma } from '@/lib/prisma'

export const OWNER_EMAIL = 'owner@findit.local'

let cachedOwner: { id: string; email: string; name: string } | null = null

export async function getOwner(): Promise<{ id: string; email: string; name: string }> {
  if (cachedOwner) return cachedOwner

  let user = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } })
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: OWNER_EMAIL,
        name: 'My FindIt',
        password: randomHex(48),
      },
    })
  }

  cachedOwner = { id: user.id, email: user.email, name: user.name ?? 'My FindIt' }
  return cachedOwner
}

function randomHex(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}