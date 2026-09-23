import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'

const PROTECTED = ['/dashboard', '/capture', '/find', '/memory', '/objects', '/account']
const AUTH_ROUTES = ['/auth']

export default auth((req) => {
  const pathname = req.nextUrl.pathname
  const isLoggedIn = !!req.auth?.user

  const protectedMatch = PROTECTED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  const authMatch = AUTH_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

  if (protectedMatch && !isLoggedIn) {
    const url = new URL('/auth/signin', req.nextUrl)
    url.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(url)
  }

  if (authMatch && isLoggedIn) {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/capture/:path*',
    '/find/:path*',
    '/memory/:path*',
    '/objects/:path*',
    '/account/:path*',
    '/auth/:path*',
  ],
}