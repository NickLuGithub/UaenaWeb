// 僅供隔離測試資料庫執行：tsx apps/api/tests/wallet.integration.ts
import { setTimeout as sleep } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import sharp from 'sharp'
import { db } from '@uaena/database'
import { registerWallet } from '../src/wallet'
import { HttpError } from '../src/errors'

const origin = 'http://localhost:8080'
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const app = Fastify()
await app.register(cookie)
app.setErrorHandler((error, _request, reply) => {
  reply.code(error instanceof HttpError ? error.statusCode : 500).send()
})
await app.register(async (api) => registerWallet(api, origin), { prefix: '/api/v1' })
const role = await db.role.upsert({ where: { name: 'MEMBER' }, create: { name: 'MEMBER' }, update: {} })
const users: string[] = []
try {
  async function makeSession() {
    const token = randomBytes(32).toString('hex')
    const user = await db.user.create({
      data: { email: `${randomUUID()}@test.invalid`, passwordHash: 'not-a-password', roleId: role.id },
    })
    users.push(user.id)
    await db.session.create({
      data: { userId: user.id, tokenHash: digest(token), expiresAt: new Date(Date.now() + 60_000) },
    })
    return { cookie: `uaena_session=${token}`, csrf: digest(`uaena-csrf:${token}`) }
  }
  const owner = await makeSession()
  const other = await makeSession()
  const body = {
    eventName: 'TEST 音樂會',
    artistName: 'TEST',
    eventDate: '2027-01-02',
    venueName: 'TEST 場館',
    eventTime: '18:00',
    ticketPrice: '1000.50',
    currency: 'TWD',
  }
  const request = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    session?: typeof owner,
    payload?: object,
    csrf = session?.csrf,
  ) =>
    app.inject({
      method,
      url,
      headers: {
        ...(session ? { cookie: session.cookie } : {}),
        origin,
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      payload,
    })
  assert.equal((await request('GET', '/api/v1/wallet/tickets')).statusCode, 401)
  assert.equal((await request('POST', '/api/v1/wallet/tickets', owner, body, 'wrong')).statusCode, 403)
  const created = await request('POST', '/api/v1/wallet/tickets', owner, body)
  assert.equal(created.statusCode, 201)
  const ticket = created.json() as {
    id: string; userConcertId: string; eventDate: string; eventLocalTime: string; eventStartAt: string | null; ticketPrice: string
  }
  assert.equal(ticket.eventDate, body.eventDate)
  assert.equal(ticket.eventLocalTime, '18:00')
  assert.equal(ticket.eventStartAt, null)
  assert.equal(ticket.ticketPrice, '1000.5') // Decimal 序列化可省略末尾零，數值仍精確。
  const path = `/api/v1/wallet/tickets/${ticket.id}`
  assert.equal((await request('GET', path, other)).statusCode, 404)
  assert.equal((await request('PATCH', path, other, body)).statusCode, 404)
  assert.equal((await request('DELETE', path, other)).statusCode, 404)
  const list = await request('GET', '/api/v1/wallet/tickets', other)
  assert.equal((list.json() as { total: number }).total, 0)
  const eventPath = '/api/v1/wallet/events/' + ticket.userConcertId
  assert.equal((await request('GET', eventPath, other)).statusCode, 404)
  const [secondSeat, thirdSeat] = await Promise.all([
    request('POST', '/api/v1/wallet/tickets', owner, { ...body, seat: '002' }),
    request('POST', '/api/v1/wallet/tickets', owner, { ...body, seat: '003' }),
  ])
  for (const joined of [secondSeat, thirdSeat]) {
    assert.equal(joined.statusCode, 201)
    assert.equal(joined.json().userConcertId, ticket.userConcertId)
  }
  const event = (await request('GET', eventPath, owner)).json()
  assert.equal(event.eventName, body.eventName)
  assert.equal(event.tickets.length, 3)
  const laterShow = await request('POST', '/api/v1/wallet/tickets', owner, { ...body, eventTime: '21:00', seat: '002' })
  assert.equal(laterShow.statusCode, 201)
  assert.notEqual(laterShow.json().userConcertId, ticket.userConcertId)
  const otherEvent = await request('POST', '/api/v1/wallet/tickets', other, body)
  assert.equal(otherEvent.statusCode, 201)
  assert.notEqual(otherEvent.json().userConcertId, ticket.userConcertId)
  assert.equal((await request('PATCH', path, owner, { ...body, seat: '001' })).statusCode, 200)
  const moved = await request('PATCH', path, owner, { ...body, eventTime: '21:00', seat: '001' })
  assert.equal(moved.json().userConcertId, laterShow.json().userConcertId)
  assert.equal((await request('DELETE', path, owner)).statusCode, 204)
  assert.equal((await request('GET', path, owner)).statusCode, 404)
  for (const joined of [secondSeat, thirdSeat, laterShow]) {
    assert.equal((await request('DELETE', '/api/v1/wallet/tickets/' + joined.json().id, owner)).statusCode, 204)
  }
  assert.equal((await request('GET', eventPath, owner)).statusCode, 404)
  if (process.env.TEST_OCR_IMAGE) {
    const upload = (payload: Buffer) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/wallet/ocr/jobs',
        headers: { cookie: owner.cookie, origin, 'x-csrf-token': owner.csrf, 'content-type': 'image/png' },
        payload,
      })
    assert.equal((await upload(Buffer.from('invalid'))).statusCode, 422)
    const image = await readFile(process.env.TEST_OCR_IMAGE)
    const expired = await db.ocrJob.create({
      data: { userId: users[0]!, input: image, maxAttempts: 3, expiresAt: new Date(0) },
    })
    const recovered = await db.ocrJob.create({
      data: {
        userId: users[0]!,
        input: image,
        maxAttempts: 3,
        expiresAt: new Date(Date.now() + 120000),
        status: 'PROCESSING',
        attempts: 1,
        leaseExpiresAt: new Date(0),
      },
    })
    const timedOut = await db.ocrJob.create({
      data: {
        userId: users[0]!, input: image, maxAttempts: 3, attempts: 3, status: 'PROCESSING',
        leaseExpiresAt: new Date(0), expiresAt: new Date(Date.now() + 120000),
      },
    })
    const response = await upload(image)
    assert.equal(response.statusCode, 202)
    const id = response.json().id
    const url = '/api/v1/wallet/ocr/jobs/' + id
    assert.equal((await request('GET', url, other)).statusCode, 404)
    assert.equal((await request('GET', url + '/preview', other)).statusCode, 404)
    const preview = await request('GET', url + '/preview', owner)
    assert.equal(preview.statusCode, 200)
    assert.equal(preview.headers['cache-control'], 'private, no-store')
    assert.equal((await sharp(preview.rawPayload).metadata()).width, (await sharp(image).metadata()).width)
    let job
    for (let i = 0; i < 100; i++) {
      job = (await request('GET', url, owner)).json()
      if (!['PENDING', 'PROCESSING'].includes(job.status)) break
      await sleep(1000)
    }
    assert.equal(job.status, 'NEEDS_REVIEW')
    assert.equal(job.errorCode, null)
    const fields = job.result.parsedFields
    assert.equal(fields.eventDate, '2027-05-16')
    assert.equal(fields.seat, '005')
    assert.equal(fields.ticketPrice, '3600')
    const confirm = () => request('POST', url + '/confirm', owner, { ...body, keepPhoto: true })
    const [first, second] = await Promise.all([confirm(), confirm()])
    assert.equal(first.statusCode, 201)
    assert.equal(second.json().id, first.json().id)
    assert.equal(second.json().userConcertId, first.json().userConcertId)
    const confirmedEventPath = '/api/v1/wallet/events/' + first.json().userConcertId
    const confirmedEvent = (await request('GET', confirmedEventPath, owner)).json()
    assert.equal(confirmedEvent.eventName, body.eventName)
    assert.equal(confirmedEvent.tickets.length, 1)
    assert.equal((await request('GET', url + '/preview', owner)).statusCode, 404)
    const detail = '/api/v1/wallet/tickets/' + first.json().id
    const photo =
      '/api/v1/wallet/attachments/' + (await request('GET', detail + '/attachments', owner)).json()[0].id
    assert.equal((await request('GET', photo, owner)).statusCode, 200)
    assert.equal((await request('GET', photo, other)).statusCode, 404)
    assert.equal((await request('POST', '/api/v1/wallet/tickets', owner, body)).statusCode, 409)
    await request('DELETE', detail, owner)
    assert.equal((await request('GET', photo, owner)).statusCode, 404)
    for (let i = 0; i < 90; i++) {
      const row = await db.ocrJob.findUniqueOrThrow({ where: { id: recovered.id } })
      if (
        row.status === 'NEEDS_REVIEW' &&
        !(await db.ocrJob.findUniqueOrThrow({ where: { id: expired.id } })).input &&
        (await db.ocrJob.findUniqueOrThrow({ where: { id: timedOut.id } })).status === 'FAILED'
      )
        break
      await sleep(1000)
    }
    const completed = await db.ocrJob.findUniqueOrThrow({ where: { id: recovered.id } })
    assert.equal(completed.status, 'NEEDS_REVIEW')
    assert.equal(completed.attempts, 2)
    assert.equal((await db.ocrJob.findUniqueOrThrow({ where: { id: expired.id } })).input, null)
    const timeoutPath = '/api/v1/wallet/ocr/jobs/' + timedOut.id
    assert.equal((await request('GET', timeoutPath, other)).statusCode, 404)
    const timeoutResult = (await request('GET', timeoutPath, owner)).json()
    assert.equal(timeoutResult.status, 'FAILED')
    assert.equal(timeoutResult.errorCode, 'TIMEOUT')
    const failed = await db.ocrJob.create({
      data: { userId: users[0]!, status: 'FAILED', input: image, attempts: 2, maxAttempts: 3, expiresAt: new Date(Date.now()+90000) },
    })
    const retry = '/api/v1/wallet/ocr/jobs/' + failed.id + '/retry'
    assert.equal((await request('POST', retry, other)).statusCode, 404)
    assert.equal((await request('POST', retry, owner)).statusCode, 204)
    assert.equal((await request('POST', retry, owner)).statusCode, 404)
    const cancel = (await upload(image)).json().id
    assert.equal((await request('POST', '/api/v1/wallet/ocr/jobs/' + cancel + '/cancel', owner)).statusCode, 204)
    assert.equal((await db.ocrJob.findUniqueOrThrow({ where: { id: cancel } })).input, null)
  }
  console.log('私人票券 CRUD、工作階段、CSRF 及跨帳號隔離通過')
} finally {
  await db.auditLog.deleteMany({ where: { userId: { in: users } } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await app.close()
  await db.$disconnect()
}
