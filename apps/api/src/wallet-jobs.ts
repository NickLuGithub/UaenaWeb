import type { FastifyInstance, FastifyRequest } from 'fastify'
import { db } from '@uaena/database'
import { z } from 'zod'
import sharp from 'sharp'
import { HttpError, notFound } from './errors'

export const route = (summary: string) => ({
  schema: { tags: ['私人票夾'], summary, security: [{ SessionCookie: [] }] },
})
export const key = (req: FastifyRequest) => z.object({ id: z.uuid() }).parse(req.params).id
const limit = Number(process.env.TICKET_MAX_UPLOAD_SIZE_MB || 8) * 1024 ** 2
async function sanitize(body: unknown) {
  try {
    if (!Buffer.isBuffer(body)) throw Error()
    const image = sharp(body, { limitInputPixels: 24000000, failOn: 'warning' })
    const meta = await image.metadata()
    if (
      !['jpeg', 'png', 'webp'].includes(meta.format) ||
      meta.width > 9000 ||
      meta.height > 9000 ||
      Math.min(meta.width, meta.height) < 80 ||
      (meta.pages ?? 1) > 1
    )
      throw Error()
    const data = await image
      .rotate()
      .resize(3600, 3600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 94 })
      .toBuffer()
    if (data.length > limit) throw Error()
    return data
  } catch {
    throw new HttpError(422, 'IMAGE', '請選擇有效的 JPEG、PNG 或 WebP 照片，最多 2400 萬像素')
  }
}
export function jobs(app: FastifyInstance, owner: (req: FastifyRequest) => string) {
  app.addContentTypeParser(
    ['image/jpeg', 'image/png', 'image/webp'],
    { parseAs: 'buffer', bodyLimit: limit },
    (_req, data, done) => done(null, data),
  )
  const upload = {
    ...route('上傳私人照片'),
    bodyLimit: limit,
    config: { rateLimit: { max: 8, timeWindow: '1 minute' } },
  }
  app.post('/ocr/jobs', upload, async (req, reply) => {
    if (process.env.OCR_ENABLED === 'false') throw new HttpError(503, 'DISABLED', '辨識暫停，請手動新增')
    const userId = owner(req)
    const input = await sanitize(req.body)
    const job = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId}::uuid FOR UPDATE`
      if ((await tx.ocrJob.count({ where: { userId, input: { not: null } } })) >= 8)
        throw new HttpError(429, 'LIMIT', '請先完成或取消其他辨識')
      return tx.ocrJob.create({
        data: {
          userId,
          input,
          maxAttempts: Number(process.env.OCR_MAX_ATTEMPTS || 3),
          expiresAt: new Date(Date.now() + Number(process.env.OCR_TEMP_RETENTION_HOURS || 24) * 3600000),
        },
        select: { id: true, status: true },
      })
    })
    return reply.code(202).send(job)
  })
  app.get('/ocr/jobs', route('待處理任務'), (req) =>
    db.ocrJob.findMany({
      where: { userId: owner(req), input: { not: null }, expiresAt: { gt: new Date() } },
      select: { id: true, status: true, createdAt: true },
    }),
  )
  for (const suffix of ['', '/result'])
    app.get('/ocr/jobs/:id' + suffix, route('辨識進度及結果'), async (req) => {
      const job = await db.ocrJob.findFirst({
        where: { id: key(req), userId: owner(req) },
        select: {
          status: true,
          expiresAt: true,
          engine: true,
          attempts: true,
          maxAttempts: true,
          result: true,
          ticket: { select: { id: true } },
        },
      })
      if (!job) throw notFound()
      if (job.expiresAt <= new Date() && !job.ticket) return { status: 'EXPIRED' }
      return job
    })
  app.get('/ocr/jobs/:id/preview', route('模糊預覽'), async (req, reply) => {
    const job = await db.ocrJob.findFirst({
      where: { id: key(req), userId: owner(req), expiresAt: { gt: new Date() } },
      select: { input: true },
    })
    if (!job?.input) throw notFound()
    return reply
      .type('image/jpeg')
      .send(await sharp(job.input).resize(48, 48, { fit: 'inside' }).blur(3).jpeg().toBuffer())
  })
  for (const action of ['cancel', 'retry'])
    app.post('/ocr/jobs/:id/' + action, route('取消或重試'), async (req, reply) => {
      const id = key(req),
        userId = owner(req)
      await db.$transaction(async (tx) => {
        const cancel = action === 'cancel'
        const result = await tx.ocrJob.updateMany({
          where: {
            id,
            userId,
            expiresAt: { gt: new Date() },
            input: { not: null },
            ...(cancel ? {} : { status: 'FAILED', attempts: { lt: tx.ocrJob.fields.maxAttempts } }),
          },
          data: cancel
            ? { status: 'CANCELLED', input: null }
            : { status: 'PENDING', availableAt: new Date(), errorCode: null },
        })
        if (!result.count) throw notFound()
        if (cancel) await tx.ocrResult.deleteMany({ where: { jobId: id } })
      })
      return reply.code(204).send()
    })
  app.get('/tickets/:id/attachments', route('私人照片清單'), (req) =>
    db.ticketAttachment.findMany({
      where: { userTicketId: key(req), ownerUserId: owner(req) },
      select: { id: true, fileSize: true, createdAt: true },
    }),
  )
  app.post('/tickets/:id/attachments', upload, async (req) => {
    const ticket = await db.userTicket.findFirst({ where: { id: key(req), userId: owner(req) } })
    if (!ticket) throw notFound()
    const content = await sanitize(req.body)
    return db.ticketAttachment.create({
      data: { userTicketId: ticket.id, ownerUserId: ticket.userId, content, fileSize: content.length },
      select: { id: true },
    })
  })
  app.get('/attachments/:id', route('查看私人照片'), async (req, reply) => {
    const photo = await db.ticketAttachment.findFirst({ where: { id: key(req), ownerUserId: owner(req) } })
    if (!photo) throw notFound()
    return reply.type('image/jpeg').send(Buffer.from(photo.content))
  })
  app.delete('/attachments/:id', route('刪除私人照片'), async (req, reply) => {
    if (!(await db.ticketAttachment.deleteMany({ where: { id: key(req), ownerUserId: owner(req) } })).count)
      throw notFound()
    return reply.code(204).send()
  })
}
