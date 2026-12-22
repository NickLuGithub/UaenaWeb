import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { db } from '@uaena/database'
import { artist } from '@uaena/shared'
import { adminSchemas, id, isAdminResource, paging, validCueOrder, type AdminResource } from '@uaena/validation'
import { z } from 'zod'
import { assertCsrf, readSession } from './auth'
import { registerMediaAdmin } from './media'
import { HttpError, notFound } from './errors'

const tables = {
  sources: 'newsSource', news: 'news', tours: 'tour', venues: 'venue', concerts: 'concert',
  tickets: 'ticketSale', albums: 'album', songs: 'song', videos: 'songVideo', versions: 'chantVersion', cues: 'chantCue',
} as const
const artistOwned = new Set<AdminResource>(['sources', 'news', 'tours', 'venues', 'concerts', 'albums', 'songs'])
const artistFilter = { artist: { slug: artist.slug } }
const artistScope: Partial<Record<AdminResource, object>> = {
  tickets: { concert: artistFilter },
  videos: { song: artistFilter },
  versions: { songVideo: { song: artistFilter } },
  cues: { version: { songVideo: { song: artistFilter } } },
}
type RecordRow = { id: string; [key: string]: unknown }
type AdminDelegate = {
  count(args: { where: object }): Promise<number>
  findMany(args: { where: object; orderBy: object[]; skip: number; take: number }): Promise<RecordRow[]>
  findFirst(args: { where: object }): Promise<RecordRow | null>
  create(args: { data: object }): Promise<RecordRow>
  update(args: { where: { id: string }; data: object }): Promise<RecordRow>
  delete(args: { where: { id: string } }): Promise<RecordRow>
}
const table = (tx: Prisma.TransactionClient, name: AdminResource) => tx[tables[name]] as unknown as AdminDelegate
const scope = (name: AdminResource) => artistScope[name] ?? artistFilter
const references: Partial<Record<AdminResource, Record<string, AdminResource>>> = {
  news: { sourceId: 'sources' }, concerts: { tourId: 'tours', venueId: 'venues' },
  tickets: { concertId: 'concerts' }, songs: { albumId: 'albums' }, videos: { songId: 'songs' },
  versions: { songVideoId: 'videos' }, cues: { versionId: 'versions' }
}
const label = (summary: string) => ({ schema: { tags: ['管理'], summary, security: [{ SessionCookie: [] }] } })
function adminRecord(resource: AdminResource, row: RecordRow) {
  if (resource === 'concerts' && row.localDate instanceof Date) {
    return { ...row, localDate: row.localDate.toISOString().slice(0, 10) }
  }
  return row
}
const resourceParam = z.object({ resource: z.string(), id: id.optional() })

export function registerAdmin(app: FastifyInstance, origin: string) {
  app.register(async admin => {
    admin.addHook('onRequest', async (req, reply) => {
      reply.header('Cache-Control', 'no-store')
      const session = await readSession(req)
      if (req.method !== 'GET' && req.method !== 'HEAD') assertCsrf(req, session.csrfToken, origin)
      req.adminId = session.user.id
    })
    registerMediaAdmin(admin)
    admin.get('/audit', label('操作紀錄'), async req => {
      const { page, limit } = paging.strict().parse(req.query)
      const [items, total] = await db.$transaction([
        db.auditLog.findMany({ include: { user: { select: { email: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
        db.auditLog.count()
      ], { isolationLevel: 'RepeatableRead' })
      return { items, total, page, limit }
    })
    admin.get('/:resource', label('資料列表'), async req => {
      const { resource } = resourceParam.parse(req.params)
      if (!isAdminResource(resource)) throw notFound()
      const { page, limit } = paging.strict().parse(req.query)
      return db.$transaction(async tx => {
        const delegate = table(tx, resource)
        const where = scope(resource)
        const [items, total] = await Promise.all([
          delegate.findMany({
            where, skip: (page - 1) * limit, take: limit,
            orderBy: resource === 'cues' ? [{ versionId: 'asc' }, { startMs: 'asc' }] : [{ updatedAt: 'desc' }, { id: 'desc' }]
          }),
          delegate.count({ where })
        ])
        return { items: items.map(item => adminRecord(resource, item)), total, page, limit }
      }, { isolationLevel: 'RepeatableRead' })
    })
    admin.get('/:resource/:id', label('讀取資料'), async req => {
      const { resource, id: recordId } = resourceParam.parse(req.params)
      if (!isAdminResource(resource)) throw notFound()
      const item = await table(db, resource).findFirst({ where: { ...scope(resource), id: recordId } })
      if (!item) throw notFound()
      return adminRecord(resource, item)
    })
    admin.post('/:resource', label('新增資料'), async (req, reply) =>
      reply.code(201).send(await write(req.params, req.body, req.adminId)))
    admin.put('/:resource/:id', label('更新資料'), async req => write(req.params, req.body, req.adminId))
    admin.delete('/:resource/:id', label('刪除資料'), async (req, reply) => {
      const { resource, id: recordId } = resourceParam.parse(req.params)
      if (!isAdminResource(resource) || !recordId) throw notFound()
      await db.$transaction(async tx => {
        const delegate = table(tx, resource)
        if (!(await delegate.findFirst({ where: { ...scope(resource), id: recordId } }))) throw notFound()
        await delegate.delete({ where: { id: recordId } })
        await tx.auditLog.create({ data: { userId: req.adminId, action: 'DELETE', resource, recordId } })
      })
      return reply.code(204).send()
    })
  }, { prefix: '/admin' })
}

async function write(params: unknown, body: unknown, userId: string) {
  const { resource, id: recordId } = resourceParam.parse(params)
  if (!isAdminResource(resource)) throw notFound()
  const data = adminSchemas[resource].parse(body)
  const fields: Record<string, unknown> = { ...data }
  return db.$transaction(async tx => {
    const delegate = table(tx, resource)
    const existing = recordId ? await delegate.findFirst({ where: { ...scope(resource), id: recordId } }) : null
    if (recordId && !existing) throw notFound()
    for (const [field, target] of Object.entries(references[resource] ?? {})) {
      const value = fields[field]
      if (value && !(await table(tx, target).findFirst({ where: { ...scope(target), id: value } }))) {
        throw new HttpError(422, 'INVALID_RELATION', `找不到對應資料（${field}）`)
      }
    }
    if (resource === 'news' && fields.status === 'PUBLISHED' && !fields.publishedAt) {
      fields.publishedAt = existing?.publishedAt ?? new Date()
    }
    if (resource === 'concerts') {
      if (fields.startsAt) fields.localDate = null
      else if (typeof fields.localDate === 'string') fields.localDate = new Date(`${fields.localDate}T00:00:00.000Z`)
    }
    if (resource === 'cues') {
      const versionId = id.parse(fields.versionId)
      const cues = await tx.chantCue.findMany({ where: { versionId, id: recordId ? { not: recordId } : undefined } })
      const { startMs, endMs } = adminSchemas.cues.parse(body)
      if (!validCueOrder([...cues, { startMs, endMs }].sort((a, b) => a.startMs - b.startMs))) {
        throw new HttpError(422, 'INVALID_TIMELINE', '應援段落不得重疊')
      }
    }
    if (!recordId && artistOwned.has(resource)) {
      fields.artistId = (await tx.artist.findUniqueOrThrow({ where: { slug: artist.slug }, select: { id: true } })).id
    }
    const saved = recordId ? await delegate.update({ where: { id: recordId }, data: fields }) : await delegate.create({ data: fields })
    await tx.auditLog.create({ data: { userId, action: recordId ? 'UPDATE' : 'CREATE', resource, recordId: saved.id } })
    return adminRecord(resource, saved)
  }, { isolationLevel: 'Serializable' })
}

declare module 'fastify' {
  interface FastifyRequest { adminId: string }
}
