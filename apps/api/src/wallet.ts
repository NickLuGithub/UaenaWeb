import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Prisma } from '@prisma/client'
import { db } from '@uaena/database'
import { id, paging } from '@uaena/validation'
import { z } from 'zod'
import { assertCsrf, memberSession } from './auth'
import { jobs, key } from './wallet-jobs'
import { concertDate } from './concert-schedule'
import { HttpError, notFound } from './errors'

const optionalText = z.string().trim().max(200).nullable().optional()
const money = z
  .string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/)
  .nullable()
  .optional()
const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
  })
  .nullable()
  .optional()
const ticketInput = z
  .object({
    concertId: id.nullish(),
    eventTime: z.iso.time({ precision: -1 }).nullish(),
    eventTimeZone: z
      .string()
      .refine((v) => v === 'UTC' || Intl.supportedValuesOf('timeZone').includes(v) || v === 'Asia/Taipei')
      .nullish(),
    ticketType: optionalText,
    ticketIssuer: optionalText,
    isStanding: z.boolean().optional(),
    actualPaidAmount: money,
    actualPaidCurrency: z
      .string()
      .refine((v) => Intl.supportedValuesOf('currency').includes(v), '請填入有效幣別')
      .nullish(),
    exchangeRate: z
      .string()
      .regex(/^\d{1,10}(?:\.\d{1,8})?$/)
      .nullish(),
    exchangeRateSource: optionalText,
    serviceFee: money,
    otherFee: money,
    eventName: z.string().trim().min(1).max(200),
    artistName: z.string().trim().min(1).max(200),
    eventDate: localDate,
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable()
      .optional(),
    city: optionalText,
    venueName: optionalText,
    eventType: optionalText,
    ticketPlatform: optionalText,
    section: optionalText,
    floor: optionalText,
    row: optionalText,
    seat: optionalText,
    admissionNumber: optionalText,
    ticketPrice: money,
    currency: z
      .string()
      .refine((v) => Intl.supportedValuesOf('currency').includes(v), '請填入有效幣別')
      .nullable()
      .optional(),
    ticketStatus: z.enum(['PURCHASED', 'ATTENDED', 'REFUNDED', 'CANCELLED', 'ARCHIVED']).default('PURCHASED'),
    isFavorite: z.boolean().default(false),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((data) => !(data.ticketPrice || data.serviceFee || data.otherFee) || Boolean(data.currency), {
    path: ['currency'],
    message: '請選擇票價幣別',
  })

const recordId = z.object({ id })
const privateRoute = (summary: string) => ({
  schema: { tags: ['私人票夾'], summary, security: [{ SessionCookie: [] }] },
})
const dateForDb = (date: string | null | undefined) => (date ? new Date(`${date}T00:00:00.000Z`) : null)
const serialize = <T extends { eventDate: Date | null }>(ticket: T) => ({
  ...ticket,
  eventDate: ticket.eventDate?.toISOString().slice(0, 10) ?? null,
})
const itineraryGroup = {
  select: { eventName: true, eventDate: true, countryCode: true },
}

export function registerWallet(app: FastifyInstance, origin: string) {
  async function session(req: FastifyRequest, write = false) {
    const result = await memberSession(req)
    if (write) assertCsrf(req, result.csrfToken, origin)
    return result
  }
  app.register(
    async (wallet) => {
      const owners = new WeakMap<FastifyRequest, string>()
      const owner = (req: FastifyRequest) => owners.get(req)!
      wallet.addHook('onRequest', async (req, reply) => {
        reply.header('Cache-Control', 'private, no-store')
        owners.set(req, (await session(req, !['GET', 'HEAD'].includes(req.method))).user.id)
      })
      jobs(wallet, owner)
      wallet.get('/concerts', privateRoute('可關聯的公開場次'), async () => {
        const concerts = await db.concert.findMany({
          where: { status: 'PUBLISHED' },
          include: { venue: true, artist: true, ticketSales: true },
        })
        return concerts.map((c) => ({
          concertId: c.id,
          eventName: c.title,
          artistName: c.artist.name,
          city: c.venue.city,
          countryCode: c.venue.country,
          venueName: c.venue.name,
          eventTimeZone: c.venue.timeZone,
          isDemo: c.isDemo,
          eventDate: concertDate(c.startsAt, c.localDate, c.venue.timeZone),
          platforms: c.ticketSales.map((s) => s.platform),
        }))
      })
      wallet.get('/statistics', privateRoute('場次與各幣別支出'), async (req) => {
        const rows = await db.userTicket.findMany({ where: { userId: owner(req) } })
        const totals = new Map<string, import('@prisma/client').Prisma.Decimal>()
        const upcoming = new Set(),
          attended = new Set()
        for (const t of rows) {
          if (['CANCELLED', 'REFUNDED'].includes(t.ticketStatus)) continue
          const day = t.eventDate?.toISOString().slice(0, 10)
          const group =
            t.userConcertId || t.concertId || JSON.stringify([day, t.artistName, t.eventName, t.venueName, t.city, t.eventStartAt])
          if (t.ticketStatus === 'ATTENDED') attended.add(group)
          if (
            t.ticketStatus === 'PURCHASED' &&
            day &&
            day >= concertDate(new Date(), null, t.eventTimeZone || 'Asia/Taipei')!
          )
            upcoming.add(group)
          const k = (day?.slice(0, 4) || '未定') + ' ' + t.currency
          for (const amount of [t.ticketPrice, t.serviceFee, t.otherFee])
            if (amount && t.currency) totals.set(k, amount.plus(totals.get(k) || 0))
        }
        const countBy = (field: 'artistName' | 'countryCode') =>
          Object.fromEntries(
            [...new Set(rows.map((t) => t[field]))].map((k) => [
              k || '未知',
              rows.filter((t) => t[field] === k).length,
            ]),
          )
        return {
          total: rows.length,
          upcoming: upcoming.size,
          attended: attended.size,
          spending: Object.fromEntries(totals),
          artists: countBy('artistName'),
          countries: countBy('countryCode'),
        }
      })
      wallet.get('/tickets', privateRoute('列出自己的票券'), async (req) => {
        const user = { id: owner(req) }
        const { page, limit } = paging.strict().parse(req.query)
        const where = { userId: user.id }
        const [items, total] = await db.$transaction(
          [
            db.userTicket.findMany({
              where,
              include: { userConcert: itineraryGroup },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              skip: (page - 1) * limit,
              take: limit,
            }),
            db.userTicket.count({ where }),
          ],
          { isolationLevel: 'RepeatableRead' },
        )
        return { items: items.map(serialize), total, page, limit }
      })
      wallet.get('/tickets/:id', privateRoute('讀取自己的票券'), async (req) => {
        const user = { id: owner(req) }
        const { id: ticketId } = recordId.parse(req.params)
        const ticket = await db.userTicket.findFirst({ where: { id: ticketId, userId: user.id } })
        if (!ticket) throw notFound()
        return serialize(ticket)
      })
      wallet.get('/events/:id', privateRoute('讀取自己的演唱會與票券'), async (req) => {
        const userId = owner(req)
        const event = await db.userConcert.findFirst({
          where: { id: key(req), userId },
          include: { tickets: { where: { userId }, orderBy: { createdAt: 'asc' } } },
        })
        if (!event) throw notFound()
        const { tickets, ...details } = event
        return { ...serialize(details), tickets: tickets.map(serialize) }
      })
      for (const path of ['/tickets', '/ocr/jobs/:id/confirm'])
        wallet.post(path, privateRoute('確認並新增私人票券'), async (req, reply) => {
          const userId = owner(req)
          const jobId = path === '/tickets' ? null : key(req)
          const { keepPhoto, allowDuplicate, ...values } = ticketInput
            .safeExtend({ keepPhoto: z.boolean().optional(), allowDuplicate: z.boolean().optional() })
            .parse(req.body)
          const result = await db.$transaction(async (tx) => {
            await lockWallet(tx, userId)
            if (jobId) {
              const existing = await tx.userTicket.findFirst({ where: { jobId, userId } })
              if (existing) return serialize(existing)
            }
            const job = jobId
              ? await tx.ocrJob.findFirst({
                  where: { id: jobId, userId, status: 'NEEDS_REVIEW', expiresAt: { gt: new Date() } },
                  include: { result: true },
                })
              : null
            if (jobId && !job?.input) throw notFound()
            const data = await prepare(tx, values)
            const userConcertId = await resolveUserConcert(tx, userId, data)
            if (!allowDuplicate) {
              const duplicate = await tx.userTicket.findFirst({
                where: {
                  userId,
                  userConcertId,
                  section: data.section ?? null,
                  row: data.row ?? null,
                  seat: data.seat ?? null,
                  admissionNumber: data.admissionNumber ?? null,
                },
              })
              if (duplicate)
                throw new HttpError(
                  409,
                  'DUPLICATE',
                  '可能重複的票券 ' +
                    [duplicate.eventName, values.eventDate, duplicate.section, duplicate.row, duplicate.seat]
                      .filter(Boolean)
                      .join(' · '),
                )
            }
            const corrections = Object.entries(job?.result?.parsedFields || {})
              .filter(([k, v]) => Reflect.get(values, k) !== v)
              .map(([k]) => k)
            if (job) {
              const updated = await tx.ocrJob.updateMany({
                where: { id: job.id, userId, status: 'NEEDS_REVIEW', expiresAt: { gt: new Date() } },
                data: { status: 'CONFIRMED', input: null },
              })
              if (!updated.count) throw notFound()
              await tx.ocrResult.deleteMany({ where: { jobId: job.id } })
            }
            const ticket = await tx.userTicket.create({
              data: { ...data, userId, userConcertId, jobId, corrections, importMethod: job ? 'OCR' : 'MANUAL' },
            })
            if (keepPhoto && job?.input)
              await tx.ticketAttachment.create({
                data: {
                  userTicketId: ticket.id,
                  ownerUserId: userId,
                  content: job.input,
                  fileSize: job.input.length,
                },
              })
            await tx.auditLog.create({
              data: { userId, action: 'CREATE', resource: 'userTicket', recordId: ticket.id },
            })
            return serialize(ticket)
          })
          return reply.code(201).send(result)
        })
      wallet.patch('/tickets/:id', privateRoute('編輯自己的票券'), async (req) => {
        const user = { id: owner(req) }
        const { id: ticketId } = recordId.parse(req.params)
        const data = ticketInput.parse(req.body)
        return serialize(
          await db.$transaction(async (tx) => {
            await lockWallet(tx, user.id)
            const current = await tx.userTicket.findFirst({ where: { id: ticketId, userId: user.id } })
            if (!current) throw notFound()
            const prepared = await prepare(tx, data)
            const userConcertId = await resolveUserConcert(tx, user.id, prepared, current.userConcertId)
            const updated = await tx.userTicket.update({
              where: { id: ticketId, userId: user.id },
              data: { ...prepared, userConcertId },
            })
            if (current.userConcertId !== userConcertId) await removeEmptyConcert(tx, user.id, current.userConcertId)
            await tx.auditLog.create({
              data: { userId: user.id, action: 'UPDATE', resource: 'userTicket', recordId: ticketId },
            })
            return updated
          }),
        )
      })
      wallet.delete('/tickets/:id', privateRoute('刪除自己的票券'), async (req, reply) => {
        const user = { id: owner(req) }
        const { id: ticketId } = recordId.parse(req.params)
        await db.$transaction(async (tx) => {
          await lockWallet(tx, user.id)
          const ticket = await tx.userTicket.findFirst({ where: { id: ticketId, userId: user.id } })
          if (!ticket) throw notFound()
          await tx.userTicket.delete({ where: { id: ticketId, userId: user.id } })
          await removeEmptyConcert(tx, user.id, ticket.userConcertId)
          await tx.auditLog.create({
            data: { userId: user.id, action: 'DELETE', resource: 'userTicket', recordId: ticketId },
          })
        })
        return reply.code(204).send()
      })
    },
    { prefix: '/wallet' },
  )
}

async function lockWallet(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId}::uuid FOR UPDATE`
}

async function removeEmptyConcert(tx: Prisma.TransactionClient, userId: string, id: string | null) {
  if (id) await tx.userConcert.deleteMany({ where: { id, userId, tickets: { none: {} } } })
}

const normalizeVenueText = (value: string | null | undefined) =>
  value?.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ') ?? ''

async function resolveUserConcert(
  tx: Prisma.TransactionClient,
  userId: string,
  ticket: Awaited<ReturnType<typeof prepare>>,
  previousId?: string | null,
) {
  const {
    concertId, eventName, artistName, venueName, city, countryCode, eventDate, eventLocalTime, eventStartAt, eventTimeZone,
  } = ticket
  const activity = {
    userId, concertId, eventName, artistName, venueName, city, countryCode,
    eventDate, eventLocalTime, eventStartAt, eventTimeZone,
  }
  if (concertId) {
    const linked = await tx.userConcert.findFirst({ where: { userId, concertId }, orderBy: { createdAt: 'asc' } })
    if (linked) return linked.id
  }

  // 日期或場館不足時，只能沿用正在編輯的活動。同行程寫入由帳號資料列鎖序列化。
  const candidates = eventDate && venueName
    ? await tx.userConcert.findMany({ where: { userId, eventDate } })
    : previousId
      ? await tx.userConcert.findMany({ where: { id: previousId, userId, eventDate } })
      : []
  const same = candidates.filter((candidate) =>
    normalizeVenueText(candidate.eventName) === normalizeVenueText(eventName) &&
    normalizeVenueText(candidate.artistName) === normalizeVenueText(artistName) &&
    normalizeVenueText(candidate.venueName) === normalizeVenueText(venueName) &&
    candidate.eventLocalTime === eventLocalTime &&
    !(candidate.concertId && concertId && candidate.concertId !== concertId) &&
    !(candidate.city && city && normalizeVenueText(candidate.city) !== normalizeVenueText(city)) &&
    !(candidate.countryCode && countryCode && candidate.countryCode !== countryCode) &&
    !(candidate.eventTimeZone && eventTimeZone && candidate.eventTimeZone !== eventTimeZone),
  )
  if (same.length !== 1) return (await tx.userConcert.create({ data: activity })).id

  const match = same[0]!
  await tx.userConcert.update({
    where: { id: match.id, userId },
    data: {
      concertId: match.concertId ?? concertId,
      city: match.city ?? city,
      countryCode: match.countryCode ?? countryCode,
      eventTimeZone: match.eventTimeZone ?? eventTimeZone,
      eventStartAt: match.eventStartAt ?? eventStartAt,
    },
  })
  return match.id
}

async function prepare(
  tx: Prisma.TransactionClient,
  values: z.infer<typeof ticketInput>,
) {
  if (
    Boolean(values.actualPaidAmount) !== Boolean(values.actualPaidCurrency) ||
    (values.exchangeRate && !values.exchangeRateSource)
  )
    throw new HttpError(422, 'PAYMENT', '請核對實際入帳金額、幣別及匯率來源')
  const { eventTime, eventDate, eventTimeZone, ...fields } = values
  const concert = fields.concertId
    ? await tx.concert.findFirst({
        where: { id: fields.concertId, status: 'PUBLISHED' },
        include: { venue: true },
      })
    : null
  if (
    fields.concertId &&
    (!concert ||
      concertDate(concert.startsAt, concert.localDate, concert.venue.timeZone) !== eventDate ||
      concert.venue.city !== fields.city)
  )
    throw new HttpError(422, 'CONCERT', '請確認關聯場次的日期與城市')
  let eventStartAt: Date | null = null
  if (eventTime && eventDate && eventTimeZone) {
    const [row] = await tx.$queryRaw<
      { instant: Date }[]
    >`SELECT (${eventDate + ' ' + eventTime}::timestamp AT TIME ZONE ${eventTimeZone}) AS instant`
    eventStartAt = row!.instant
    if (
      eventStartAt.toLocaleTimeString('en-GB', { timeZone: eventTimeZone, hour: '2-digit', minute: '2-digit' }) !==
      eventTime
    )
      throw new HttpError(422, 'TIME', '當地時間無效')
  }
  return {
    ...fields,
    artistId: concert?.artistId ?? null,
    eventDate: dateForDb(eventDate),
    eventLocalTime: eventTime ?? null,
    eventStartAt,
    eventTimeZone,
  }
}
