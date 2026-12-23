import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import { loginInput } from '@uaena/validation'
import { db } from '@uaena/database'
import { assertCsrf, assertOrigin, login, logout, memberSession } from './auth'
import { registerAdmin } from './admin'
import { HttpError } from './errors'
import { registerPublic } from './public'
import { registerWallet } from './wallet'

const origin = new URL(process.env.PUBLIC_ORIGIN ?? 'http://localhost:8080').origin
const secure = origin.startsWith('https:')
if (process.env.REQUIRE_HTTPS === 'true' && !secure) throw new Error('PUBLIC_ORIGIN 必須使用 HTTPS')

const app = Fastify({ logger: { serializers: { req: request => ({ method:request.method, url:request.url?.split("?")[0]?.startsWith("/api/v1/wallet") ? "/api/v1/wallet" : request.url }) } }, trustProxy: (_address, hop) => hop === 0, bodyLimit: 96 * 1024, ajv: { customOptions: { removeAdditional: false } } })
await app.register(cookie)
await app.register(rateLimit, { max: 180, timeWindow: '1 minute' })
await app.register(swagger, {
  openapi: {
    info: { title: 'UAENA HUB API', version: '1.0.0', description: '繁體中文非官方粉絲網站 API' },
    components: { securitySchemes: { SessionCookie: { type: 'apiKey', in: 'cookie', name: 'uaena_session' } } }
  }
})
await app.register(swaggerUi, { routePrefix: '/api/v1/docs', staticCSP: false })

app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: '找不到指定路徑', requestId: req.id } }))
app.setErrorHandler((error, req, reply) => {
  let issue: HttpError
  if (error instanceof HttpError) issue = error
  else if (error instanceof ZodError) {
    const details = error.issues.map(item => `${item.path.join('.') || '資料'} ${item.message}`).join('；')
    issue = new HttpError(422, 'VALIDATION_FAILED', details)
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2003', 'P2025', 'P2034'].includes(error.code)) {
    issue = new HttpError(409, 'CONFLICT', '資料已存在、仍被其他項目引用或已變更，請重新整理後再試')
  } else if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
    && error.statusCode >= 400 && error.statusCode < 500) {
    issue = new HttpError(error.statusCode, error.statusCode === 429 ? 'RATE_LIMITED' : 'BAD_REQUEST',
      error.statusCode === 429 ? '請稍後再試' : '請求格式有誤')
  } else {
    req.log.error(req.url.includes('/wallet') ? {code:'WALLET_ERROR'} : { err: error }, 'request failed')
    issue = new HttpError(500, 'INTERNAL_ERROR', '服務暫時無法處理請求')
  }
  reply.code(issue.statusCode).send({ error: { code: issue.code, message: issue.message, requestId: req.id } })
})

app.get('/health/live', { schema: { tags: ['服務狀態'], summary: '程序存活' } }, async () => ({ status: 'ok' }))
app.get('/health/ready', { schema: { tags: ['服務狀態'], summary: '資料庫就緒' } }, async () => {
  try {
    await db.$queryRaw`SELECT 1`
    return { status: 'ready' }
  } catch {
    throw new HttpError(503, 'DB_UNAVAILABLE', '資料庫尚未就緒')
  }
})
await app.register(async api => {
  registerPublic(api)
  api.post('/auth/login', {
    config: { rateLimit: { max: 8, timeWindow: '1 minute' } },
    schema: { tags: ['登入'], summary: '會員登入', body: {
      type: 'object', required: ['email', 'password'], additionalProperties: false,
      properties: { email: { type: 'string' }, password: { type: 'string' } }
    } }
  }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    assertOrigin(req, origin)
    const { email, password } = loginInput.parse(req.body)
    return login(reply, req, email, password, secure)
  })
  api.post('/auth/logout', { schema: { tags: ['登入'], summary: '登出' } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const session = await memberSession(req)
    assertCsrf(req, session.csrfToken, origin)
    return logout(reply, session, secure)
  })
  api.get('/auth/me', { schema: { tags: ['登入'], summary: '查詢目前工作階段' } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const { user, csrfToken } = await memberSession(req)
    return { user, csrfToken }
  })
  registerAdmin(api, origin)
  registerWallet(api, origin)
}, { prefix: '/api/v1' })

app.addHook('onClose', () => db.$disconnect())
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { void app.close() })
await app.listen({ port: 3000, host: '0.0.0.0' })
