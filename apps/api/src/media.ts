import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { MediaCategory, MediaReviewStatus, MediaSourceType, type MediaAsset, type Prisma } from '@prisma/client'
import { db } from '@uaena/database'
import { artist, mediaSlotCategories, mediaWidths, type MediaSlot } from '@uaena/shared'
import { LocalStorageProvider } from '@uaena/storage'
import { id, paging } from '@uaena/validation'
import sharp from 'sharp'
import { z } from 'zod'
import { HttpError, notFound } from './errors'

const storage = new LocalStorageProvider(process.env.MEDIA_DIRECTORY ?? '/workspace/media')
const maxBytes = 8 * 1024 * 1024
const published = { artist: { slug: artist.slug }, status: 'PUBLISHED' as const }
const mediaParam = z.object({ id })
const targetParam = z.object({ id, slot: z.enum(['news', 'concerts', 'albums']), targetId: id })
const publicSelect = {
  id: true, altText: true, attribution: true, photographer: true, sourceUrl: true, sourceType: true,
  width: true, height: true, reviewStatus: true, isAiGenerated: true,
} satisfies Prisma.MediaAssetSelect
type MediaProjection = Prisma.MediaAssetGetPayload<{ select: typeof publicSelect }>

function approved(media: Pick<MediaAsset, 'reviewStatus' | 'isAiGenerated' | 'sourceType'>) {
  return media.reviewStatus === 'APPROVED' && !media.isAiGenerated && media.sourceType !== 'UNKNOWN'
}
export const mediaSelection = { select: { ...publicSelect, category: true } } as const

export function publicMedia(media: (MediaProjection & { category: MediaAsset['category'] }) | null, slot: MediaSlot) {
  if (!media || !approved(media)) return null
  const { category, ...fields } = media
  return mediaSlotCategories[slot].some(allowed => allowed === category) ? fields : null
}
const eligibility = {
  reviewStatus: 'APPROVED', isAiGenerated: false, sourceType: { not: 'UNKNOWN' },
} satisfies Prisma.MediaAssetWhereInput
const publicUsage: Prisma.MediaAssetWhereInput[] = [
  { category: { in: mediaSlotCategories.hero }, homeHero: { isNot: null } },
  { category: { in: mediaSlotCategories.news }, news: { some: published } },
  { category: { in: mediaSlotCategories.concerts }, concerts: { some: published } },
  { category: { in: mediaSlotCategories.albums }, albums: { some: { artist: published.artist, songs: { some: published } } } },
]
const cropValue = () => z.number().int().min(0).max(100)
const crop = z.object({ desktopX: cropValue(), desktopY: cropValue(), mobileX: cropValue(), mobileY: cropValue() }).strict()
const text = (max = 500) => z.string().trim().max(max).transform(value => value || null).nullable()
const url = z.url({ protocol: /^https?$/ }).max(2000).nullable()
const metadataFields = z.object({
  category: z.enum(MediaCategory), sourceType: z.enum(MediaSourceType), reviewStatus: z.enum(MediaReviewStatus),
  isAiGenerated: z.boolean(), altText: z.string().trim().max(260), sourceUrl: url,
  photographer: text(), rightsHolder: text(), licenseType: text(), licenseEvidence: text(5000),
  licenseUrl: url, licenseScope: text(1500), attribution: text(),
})
const fields = metadataFields.extend({ attested: z.boolean() }).strict().superRefine((data, ctx) => {
  if (data.reviewStatus !== 'APPROVED') return
  if (data.isAiGenerated || data.sourceType === 'UNKNOWN') {
    ctx.addIssue({ code: 'custom', path: ['reviewStatus'], message: '核准前須人工確認素材來源及網站使用權，且不得為 AI 生成素材' })
  }
  for (const field of ['altText', 'rightsHolder', 'licenseType', 'licenseEvidence', 'licenseScope', 'attribution'] as const) {
    if (!data[field]) ctx.addIssue({ code: 'custom', path: [field], message: '核准前須填寫此欄' })
  }
  if (data.sourceType === 'OWNER_PHOTO' && !data.photographer) {
    ctx.addIssue({ code: 'custom', path: ['photographer'], message: '自行拍攝的照片須記錄攝影者' })
  }
})
const adminInclude = {
  homeHero: { select: { desktopX: true, desktopY: true, mobileX: true, mobileY: true } },
  news: { select: { id: true, title: true }, orderBy: { title: 'asc' } },
  concerts: { select: { id: true, title: true }, orderBy: { title: 'asc' } },
  albums: { select: { id: true, title: true }, orderBy: { title: 'asc' } },
} satisfies Prisma.MediaAssetInclude

function keyFor(key: string, width?: number) {
  return width && width < 1920 ? `${key}-${width}.webp` : `${key}.webp`
}

async function sendImage(asset: Pick<MediaAsset, 'storageKey' | 'width'>, reply: FastifyReply, width?: number) {
  const stream = storage.open(keyFor(asset.storageKey, width && width < asset.width ? width : undefined))
  try { await once(stream, 'open') }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw notFound()
    throw error
  }
  return reply.type('image/webp').headers({
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex',
  }).send(stream)
}

export function registerMediaPublic(app: FastifyInstance) {
  app.get('/media/:id/image', async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const params = mediaParam.safeParse(req.params)
    if (!params.success) throw notFound()
    const { w } = z.object({ w: z.enum(['480', '960', '1920']).optional() }).strict().parse(req.query)
    const asset = await db.mediaAsset.findFirst({
      where: { id: params.data.id, ...eligibility, OR: publicUsage },
      select: { storageKey: true, width: true },
    })
    if (!asset) throw notFound()
    return sendImage(asset, reply, w ? Number(w) : undefined)
  })
}

async function raster(body: Buffer) {
  const jpeg = body.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
  const png = body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const webp = body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP'
  if (!jpeg && !png && !webp) throw new HttpError(415, 'MEDIA_TYPE', '請上傳 JPEG、PNG 或 WebP 圖片')
  try {
    const input = sharp(body, { limitInputPixels: 20_000_000, failOn: 'warning' })
    const metadata = await input.metadata()
    if ((metadata.pages ?? 1) > 1) throw new Error('animated image')
    return await input.autoOrient().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer({ resolveWithObject: true })
  } catch {
    throw new HttpError(422, 'MEDIA_INVALID', '圖片無法讀取，僅接受不超過 2,000 萬像素的靜態圖片')
  }
}

async function requireAsset(tx: Prisma.TransactionClient, assetId: string, slot: MediaSlot) {
  const media = await tx.mediaAsset.findUnique({ where: { id: assetId } })
  if (!media) throw notFound()
  if (!approved(media) || !mediaSlotCategories[slot].some(category => category === media.category)) {
    throw new HttpError(422, 'MEDIA_NOT_ELIGIBLE', '請選擇已核准且符合此位置分類的素材')
  }
}

const resource = 'media'
const txOptions = { isolationLevel: 'Serializable' } as const
export function registerMediaAdmin(admin: FastifyInstance) {
  admin.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: maxBytes }, (_req, body, done) => done(null, body))
  admin.get('/media', async req => {
    const { page, limit } = paging.strict().parse(req.query)
    const [items, total] = await db.$transaction([
      db.mediaAsset.findMany({
        include: adminInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
      }),
      db.mediaAsset.count(),
    ], { isolationLevel: 'RepeatableRead' })
    return { items, total, page, limit }
  })
  admin.get('/media/:id', async req => {
    const { id } = mediaParam.parse(req.params)
    const result = await db.mediaAsset.findUnique({ where: { id }, include: adminInclude })
    if (!result) throw notFound()
    return result
  })
  admin.get('/media/:id/image', async (req, reply) => {
    const { id } = mediaParam.parse(req.params)
    const asset = await db.mediaAsset.findUnique({ where: { id }, select: { storageKey: true, width: true } })
    if (!asset) throw notFound()
    return sendImage(asset, reply)
  })
  admin.post('/media', { bodyLimit: maxBytes, config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, 'MEDIA_TYPE', '請上傳圖片檔')
    const { name } = z.object({
      name: z.string().trim().min(1).max(240).regex(/^[^\p{Cc}/\\]+$/u),
    }).strict().parse(req.query)
    const { data, info } = await raster(req.body)
    const storageKey = randomUUID()
    const keys = [keyFor(storageKey)]
    let saved
    try {
      await storage.put(keys[0]!, data)
      for (const width of mediaWidths) {
        if (width >= info.width) break
        const key = keyFor(storageKey, width)
        keys.push(key)
        await storage.put(key, await sharp(data).resize({ width }).webp({ quality: 82 }).toBuffer())
      }
      saved = await db.$transaction(async tx => {
        const asset = await tx.mediaAsset.create({
          data: { fileName: name, storageKey, mimeType: 'image/webp', width: info.width, height: info.height },
          include: adminInclude,
        })
        await tx.auditLog.create({ data: { userId: req.adminId, action: 'UPLOAD', resource, recordId: asset.id } })
        return asset
      })
    } catch (error) {
      await Promise.allSettled(keys.map(key => storage.delete(key)))
      throw error
    }
    return reply.code(201).send(saved)
  })
  admin.put('/media/:id', async req => {
    const { id } = mediaParam.parse(req.params)
    const checked = fields.parse(req.body)
    const { attested, ...data } = checked
    if (data.reviewStatus === 'APPROVED' && !attested) throw new HttpError(422, 'MEDIA_NOT_ATTESTED', '核准前須人工確認授權')
    return db.$transaction(async tx => {
      const previous = await tx.mediaAsset.findUnique({ where: { id }, include: adminInclude })
      if (!previous) throw notFound()
      for (const [slot, used] of Object.entries({
        hero: previous.homeHero, news: previous.news.length, concerts: previous.concerts.length, albums: previous.albums.length,
      })) {
        if (used && !mediaSlotCategories[slot as MediaSlot].some(category => category === data.category)) {
          throw new HttpError(422, 'MEDIA_CATEGORY_IN_USE', '變更分類前，請先移除此素材在不相容位置的配置')
        }
      }
      const review = data.reviewStatus === 'PENDING' ? { reviewedBy: null, reviewedAt: null }
        : { reviewedBy: req.adminId, reviewedAt: new Date() }
      const result = await tx.mediaAsset.update({ where: { id }, data: { ...data, ...review }, include: adminInclude })
      await tx.auditLog.create({
        data: { userId: req.adminId, action: previous.reviewStatus === data.reviewStatus ? 'UPDATE' : data.reviewStatus, resource, recordId: id },
      })
      return result
    }, txOptions)
  })
  admin.put('/media/:id/hero', async req => {
    const { id } = mediaParam.parse(req.params)
    const data = crop.parse(req.body)
    return db.$transaction(async tx => {
      await requireAsset(tx, id, 'hero')
      const result = await tx.homeHero.upsert({
        where: { id: 'home' }, create: { ...data, mediaId: id }, update: { ...data, mediaId: id },
      })
      await tx.auditLog.create({ data: { userId: req.adminId, action: 'SET_HERO', resource, recordId: id } })
      return result
    }, txOptions)
  })
  admin.delete('/media/:id/hero', async (req, reply) => {
    const { id } = mediaParam.parse(req.params)
    await db.$transaction(async tx => {
      const result = await tx.homeHero.deleteMany({ where: { id: 'home', mediaId: id } })
      if (!result.count) throw notFound()
      await tx.auditLog.create({ data: { userId: req.adminId, action: 'CLEAR_HERO', resource, recordId: id } })
    }, txOptions)
    return reply.code(204).send()
  })
  admin.get('/media-targets/:slot', async req => {
    const { slot } = z.object({ slot: targetParam.shape.slot }).parse(req.params)
    const { q } = z.object({ q: z.string().trim().max(100).optional() }).strict().parse(req.query)
    const options = {
      where: { artist: published.artist, title: q ? { contains: q, mode: 'insensitive' as const } : undefined },
      orderBy: [{ title: 'asc' as const }, { id: 'asc' as const }], take: 30, select: { id: true, title: true },
    }
    if (slot === 'news') return db.news.findMany(options)
    if (slot === 'concerts') return db.concert.findMany(options)
    return db.album.findMany(options)
  })
  admin.route({
    method: ['PUT', 'DELETE'], url: '/media/:id/usage/:slot/:targetId',
    handler: async (req, reply) => {
      const { id, slot, targetId } = targetParam.parse(req.params)
      const attach = req.method === 'PUT'
      await db.$transaction(async tx => {
        if (attach) await requireAsset(tx, id, slot)
        const where = { id: targetId, artist: published.artist }
        const value = attach ? id : null
        const result = slot === 'news'
          ? await tx.news.updateMany({ where: { ...where, mediaId: attach ? undefined : id }, data: { mediaId: value } })
          : slot === 'concerts'
            ? await tx.concert.updateMany({ where: { ...where, posterId: attach ? undefined : id }, data: { posterId: value } })
            : await tx.album.updateMany({ where: { ...where, coverId: attach ? undefined : id }, data: { coverId: value } })
        if (!result.count) throw notFound()
        await tx.auditLog.createMany({ data: [
          { userId: req.adminId, action: attach ? 'ATTACH' : 'DETACH', resource: `media/${slot}`, recordId: id },
          { userId: req.adminId, action: attach ? 'SET_MEDIA' : 'CLEAR_MEDIA', resource: slot, recordId: targetId },
        ] })
      }, txOptions)
      return reply.code(204).send()
    },
  })
}
