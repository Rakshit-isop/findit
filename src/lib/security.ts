// Single place for owner resolution and strict data isolation.
//
// FindIt is a single-owner app: there are no accounts, so every request acts
// as the app owner. Every data access MUST still pass through `requireUser`
// so queries stay scoped by the owner id. Rule: never query by `id` alone —
// always by `{ id, userId }`.

import { getOwner } from '@/lib/owner'

export interface SessionUser {
  id: string
  email: string
  name?: string | null
}

export class AuthError extends Error {
  constructor(message = 'This action is not available') {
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

/** Returns the app owner. Never throws. */
export async function getSessionUser(): Promise<SessionUser> {
  return getOwner()
}

/** Returns the app owner, or throws AuthError (kept for route symmetry). */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new AuthError()
  return user
}

/** True when the given object belongs to the given user id. */
export function owns(userId: string, record?: { userId?: string | null } | null): boolean {
  return !!record && record.userId === userId
}