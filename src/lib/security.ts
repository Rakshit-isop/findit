// Single place for session resolution and strict user-data isolation.
//
// Every data access in the app MUST pass through these helpers so that a user
// can never reach another user's records. Rule: never query by `id` alone —
// always by `{ id, userId }`.

import { auth } from '@/lib/auth'

export interface SessionUser {
  id: string
  email: string
  name?: string | null
}

export class AuthError extends Error {
  constructor(message = 'You must be signed in') {
    super(message)
    this.name = 'AuthError'
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message)
    this.name = 'NotFoundError'
  }
}

export class ForbiddenError extends Error {
  constructor(message = 'Not allowed') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

/**
 * Maps an error from a route handler's catch block to an HTTP response:
 * AuthError -> 401, NotFoundError -> 404, ForbiddenError -> 403,
 * anything else -> 500.
 */
import { NextResponse } from 'next/server'

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: 'You must be signed in' }, { status: 401 })
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 })
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 })
  }
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
}

/** Returns the authenticated user or null. Never throws. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth()
  if (!session?.user?.id || !session.user.email) return null
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  }
}

/** Returns the authenticated user or throws AuthError. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new AuthError()
  return user
}

/** True when the given object belongs to the given user id. */
export function owns(userId: string, record?: { userId?: string | null } | null): boolean {
  return !!record && record.userId === userId
}