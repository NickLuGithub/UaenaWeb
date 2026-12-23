import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { db } from '@uaena/database'
import { HttpError } from './errors'

const derive = promisify(scrypt)
const tokenCookie = 'uaena_session'
const ttlSeconds = 60 * 60 * 12
const dummyHash = '00000000000000000000000000000000:' + '0'.repeat(128)
const hexDigest = (value: string) => createHash('sha256').update(value).digest('hex')
const csrfToken = (token: string) => hexDigest(`uaena-csrf:${token}`)

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64) as Buffer
  return `${salt}:${key.toString('hex')}`
}

export async function verifyPassword(password: string, hash = dummyHash) {
  const [salt, stored] = hash.split(':')
  if (!salt || !stored || !/^[0-9a-f]{128}$/.test(stored)) return false
  const computed = await derive(password, salt, 64) as Buffer
  return timingSafeEqual(computed, Buffer.from(stored, 'hex'))
}

export function assertOrigin(req: FastifyRequest, origin: string) {
  if (req.headers.origin !== origin) throw new HttpError(403, 'ORIGIN_REJECTED', '請從本站進行操作')
}

export async function memberSession(req: FastifyRequest) {
  const token = req.cookies[tokenCookie]
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new HttpError(401, 'UNAUTHENTICATED', '請先登入')
  const session = await db.session.findUnique({
    where: { tokenHash: hexDigest(token) },
    include: { user: { select: { id: true, email: true, disabled: true, role: { select: { name: true } } } } }
  })
  if (!session || session.user.disabled || session.expiresAt <= new Date()) throw new HttpError(401, 'UNAUTHENTICATED', '請先登入')

  return { id: session.id, user: { id: session.user.id, email: session.user.email, role: session.user.role.name }, csrfToken: csrfToken(token) }
}

export function assertCsrf(req: FastifyRequest, expected: string, origin: string) {
  assertOrigin(req, origin)
  const token = req.headers['x-csrf-token']
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
    throw new HttpError(403, 'CSRF_REJECTED', '請重新整理頁面再試一次')
  }
}

const cookieOptions = (secure: boolean) => ({ path: '/', httpOnly: true, secure, sameSite: 'strict' as const })

export async function login(reply: FastifyReply, req: FastifyRequest, email: string, password: string, secure: boolean) {
  const user = await db.user.findUnique({ where: { email }, include: { role: true } })
  const valid = await verifyPassword(password, user?.passwordHash)
  if (!user || !valid || user.disabled || !['ADMIN','MEMBER'].includes(user.role.name)) throw new HttpError(401, 'INVALID_LOGIN', '帳號或密碼錯誤')
  const token = randomBytes(32).toString('hex')
  await db.$transaction([
    db.session.deleteMany({ where: { OR: [
      { expiresAt: { lte: new Date() } }, { tokenHash: hexDigest(req.cookies[tokenCookie] ?? '') }
    ] } }),
    db.session.create({ data: { tokenHash: hexDigest(token), userId: user.id, expiresAt: new Date(Date.now() + ttlSeconds * 1000) } }),
    db.auditLog.create({ data: { userId: user.id, action: 'LOGIN', resource: 'auth' } })
  ])
  reply.setCookie(tokenCookie, token, { ...cookieOptions(secure), maxAge: ttlSeconds })
  return { user: { id: user.id, email: user.email, role: user.role.name }, csrfToken: csrfToken(token) }
}

export async function logout(reply: FastifyReply, session: Awaited<ReturnType<typeof readSession>>, secure: boolean) {
  await db.$transaction([
    db.session.deleteMany({ where: { id: session.id } }),
    db.auditLog.create({ data: { userId: session.user.id, action: 'LOGOUT', resource: 'auth' } })
  ])
  reply.clearCookie(tokenCookie, cookieOptions(secure)).code(204).send()
}

export async function readSession(req: FastifyRequest) {
  const session = await memberSession(req)
  if (session.user.role !== 'ADMIN') throw new HttpError(403,'FORBIDDEN','此功能需要管理員權限')
  return session
}
