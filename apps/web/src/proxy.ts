import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { siteIndexable } from './lib/deployment'

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString('base64')
  const development = process.env.NODE_ENV === 'development'
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ''} https://www.youtube.com https://s.ytimg.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "object-src 'none'",
    `connect-src 'self'${development ? ' ws: wss:' : ''}`,
    'frame-src https://www.youtube.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('content-security-policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  if (!siteIndexable() || /^\/(?:admin|wallet)(?:\/|$)/.test(request.nextUrl.pathname)) {
    response.headers.set('X-Robots-Tag', 'noindex')
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|images/|fonts/|flags/|licenses/|health$).*)'],
}
