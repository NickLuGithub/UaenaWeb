import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { db } from '@uaena/database'
import { artist as artistProfile } from '@uaena/shared'
import { concertQuery, concertSaleStatus as saleStatusSchema, id, newsQuery, slug, songQuery } from '@uaena/validation'
import { z } from 'zod'
import { mediaSelection, publicMedia, registerMediaPublic } from './media'
import { notFound } from './errors'
import { concertDate, concertMonthRange, concertSaleStatus } from './concert-schedule'
import { ticketAnnouncement } from './ticket-announcements'

const artist = { slug: artistProfile.slug }
const published = { artist, status: 'PUBLISHED' as const }
const newsFields = { include: { source: { select: { name: true } }, media: mediaSelection }, omit: { mediaId: true } } as const
function publicNews({ media, ...row }: Prisma.NewsGetPayload<typeof newsFields>) {
  return { ...row, media: publicMedia(media, 'news') }
}
const concertInclude = {
  venue: true,
  tour: true,
  ticketSales: { orderBy: [{ startsAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }] }
} satisfies Prisma.ConcertInclude
const songInclude = { album: { include: { cover: mediaSelection }, omit: { coverId: true } } } as const
function publicSong<T extends Prisma.SongGetPayload<{ include: typeof songInclude }>>({ album, ...row }: T) {
  if (!album) return { ...row, album: null }
  const { cover, ...fields } = album
  return { ...row, album: { ...fields, cover: publicMedia(cover, 'albums') } }
}
const concertFields = { include: concertInclude, omit: { posterId: true } } as const
type ConcertRecord = Prisma.ConcertGetPayload<typeof concertFields>
function publicConcert(row: ConcertRecord, now: Date) {
  return {
    ...row,
    localDate: row.localDate?.toISOString().slice(0, 10) ?? null,
    calendarDate: concertDate(row.startsAt, row.localDate, row.venue.timeZone),
    saleStatus: concertSaleStatus(row.ticketSales, now),
  }
}
const concertOrder = [{ startsAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }] satisfies Prisma.ConcertOrderByWithRelationInput[]
const newsOrder = [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }] satisfies Prisma.NewsOrderByWithRelationInput[]
const bounds = ({ page, limit }: { page: number; limit: number }) => ({ skip: (page - 1) * limit, take: limit })
const insensitive = (contains: string) => ({ contains, mode: 'insensitive' as const })
const listOptions = (summary: string, filters: Record<string, object> = {}) => ({ schema: {
  tags: ['公開內容'], summary, querystring: {
    type: 'object',
    properties: { page: { type: 'integer', minimum: 1, maximum: 10000 }, limit: { type: 'integer', minimum: 1, maximum: 50 }, ...filters }
  }
} })
const detailOptions = (summary: string, key: string, format?: string) => ({ schema: {
  tags: ['公開內容'], summary, params: {
    type: 'object', required: [key], properties: { [key]: { type: 'string', ...(format ? { format } : {}) } },
  }
} })
const idParam = z.object({ id })

export function registerPublic(app: FastifyInstance) {
  registerMediaPublic(app)
  app.get('/seo/urls', { schema: { tags: ['公開內容'], summary: '可索引公開內容的網址與更新時間' } }, async (_req, reply) => {
    const publicVersion = { status: 'PUBLISHED', isDemo: false } as const
    const mostRecent = (...dates: Date[]) => new Date(Math.max(...dates.map(date => date.valueOf())))
    const [news, concerts, songs] = await db.$transaction([
      db.news.findMany({
        where: { ...published, isDemo: false }, orderBy: { slug: 'asc' },
        select: { slug: true, updatedAt: true, source: { select: { updatedAt: true } } }
      }),
      db.concert.findMany({
        where: { ...published, isDemo: false, tour: { isDemo: false } }, orderBy: { id: 'asc' },
        select: {
          id: true, updatedAt: true, tour: { select: { updatedAt: true } }, venue: { select: { updatedAt: true } },
          ticketSales: { orderBy: { updatedAt: 'desc' }, take: 1, select: { updatedAt: true } }
        }
      }),
      db.song.findMany({
        where: { ...published, videos: { some: { official: true, versions: { some: publicVersion } } } }, orderBy: { id: 'asc' },
        select: { id: true }
      }),
    ], { isolationLevel: 'RepeatableRead' })
    reply.header('Cache-Control', 'no-store')
    return [
      ...news.map(item => ({ path: `/news/${item.slug}`, lastModified: mostRecent(item.updatedAt, item.source.updatedAt) })),
      ...concerts.map(item => ({
        path: `/concerts/${item.id}`, lastModified: mostRecent(
          item.updatedAt, item.venue.updatedAt, item.tour.updatedAt, ...item.ticketSales.map(ticket => ticket.updatedAt)
        ),
      })),
      ...songs.map(item => ({ path: `/fan-chant/${item.id}` })),
    ]
  })
  app.get('/news', listOptions('新聞列表', { q: { type: 'string', maxLength: 100 }, category: { type: 'string', enum: ['OFFICIAL', 'MUSIC', 'CONCERT', 'DRAMA', 'OTHER'] } }), async req => {
    const { q, category, page, limit } = newsQuery.parse(req.query)
    const where: Prisma.NewsWhereInput = {
      ...published, category,
      ...(q ? { OR: [{ title: insensitive(q) }, { summary: insensitive(q) }, { body: insensitive(q) }] } : {})
    }
    const [items, total] = await db.$transaction([
      db.news.findMany({ where, ...newsFields, orderBy: newsOrder, ...bounds({ page, limit }) }),
      db.news.count({ where })
    ], { isolationLevel: 'RepeatableRead' })
    return { items: items.map(publicNews), total, page, limit }
  })
  app.get('/news/:slug', detailOptions('新聞詳情', 'slug'), async req => {
    const params = z.object({ slug }).parse(req.params)
    const result = await db.news.findFirst({ where: { ...published, slug: params.slug }, ...newsFields })
    if (!result) throw notFound()
    return publicNews(result)
  })
  app.get('/concerts', listOptions('演唱會列表', {
    country: { type: 'string', pattern: '^[A-Z]{2}$' }, city: { type: 'string', maxLength: 100 },
    q: { type: 'string', maxLength: 100 }, tourId: { type: 'string', format: 'uuid' },
    saleStatus: { type: 'string', enum: saleStatusSchema.options },
    month: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' },
    schedule: { type: 'string', enum: ['undated'] }
  }), async req => {
    const { country, city, q, tourId, month, schedule, saleStatus, page, limit } = concertQuery.parse(req.query)
    const now = new Date()
    const range = month ? concertMonthRange(month) : null
    const where: Prisma.ConcertWhereInput = {
      ...published, tourId, venue: { country, city: city ? { equals: city, mode: 'insensitive' } : undefined },
      AND: [
        ...(q ? [{ OR: [
          { title: insensitive(q) }, { venue: { name: insensitive(q) } },
          { venue: { city: insensitive(q) } }, { tour: { title: insensitive(q) } }
        ] }] : []),
        ...(schedule === 'undated' ? [{ startsAt: null, localDate: null }] : []),
        ...(range ? [{ OR: [
          { startsAt: { gte: range.early, lt: range.late } },
          { startsAt: null, localDate: { gte: range.start, lt: range.end } }
        ] }] : []),
      ],
    }
    const args = { where, ...concertFields, orderBy: concertOrder }
    const { skip, take } = bounds({ page, limit })
    if (month || saleStatus) {
      const candidates = await db.concert.findMany(args)
      const matches = candidates.map(row => publicConcert(row, now)).filter(row =>
        (!month || row.calendarDate?.startsWith(month)) && (!saleStatus || row.saleStatus === saleStatus)
      )
      return { items: matches.slice(skip, skip + take), total: matches.length, page, limit }
    }
    const [items, total] = await db.$transaction([
      db.concert.findMany({ ...args, skip, take }), db.concert.count({ where })
    ], { isolationLevel: 'RepeatableRead' })
    return { items: items.map(row => publicConcert(row, now)), total, page, limit }
  })
  app.get('/concert-filters', { schema: { tags: ['公開內容'], summary: '已發布場次的城市與國家' } }, async () =>
    db.venue.findMany({
      where: { concerts: { some: published } }, select: { city: true, country: true },
      distinct: ['country', 'city'], orderBy: [{ country: 'asc' }, { city: 'asc' }]
    }))
  app.get('/concert-tours', { schema: { tags: ['公開內容'], summary: '已發布場次的巡演' } }, async () =>
    db.tour.findMany({
      where: { concerts: { some: published } }, select: { id: true, title: true }, orderBy: { title: 'asc' }
    }))
  app.get('/concerts/:id', detailOptions('演唱會詳情', 'id', 'uuid'), async req => {
    const { id: concertId } = idParam.parse(req.params)
    const result = await db.concert.findFirst({ where: { ...published, id: concertId }, ...concertFields, include: { ...concertInclude, poster: mediaSelection } })
    if (!result) throw notFound()
    const { poster, ...row } = result
    const concert = publicConcert(row, new Date())
    return {
      ...concert,
      poster: publicMedia(poster, 'concerts'),
      ticketSales: concert.ticketSales.map(ticket => ({
        ...ticket,
        announcementSource: concert.isDemo || concert.tour.isDemo ? undefined : ticketAnnouncement(concert, concert.calendarDate, ticket),
      })),
    }
  })
  app.get('/songs', listOptions('歌曲列表', { q: { type: 'string', maxLength: 100 }, albumId: { type: 'string', format: 'uuid' } }), async req => {
    const { q, albumId, page, limit } = songQuery.parse(req.query)
    const where: Prisma.SongWhereInput = {
      ...published, albumId, ...(q ? { OR: [
        { title: insensitive(q) }, { koreanTitle: insensitive(q) }, { album: { title: insensitive(q) } }
      ] } : {})
    }
    const [items, total] = await db.$transaction([
      db.song.findMany({ where, include: songInclude, orderBy: [{ featured: 'desc' }, { title: 'asc' }, { id: 'asc' }], ...bounds({ page, limit }) }),
      db.song.count({ where })
    ], { isolationLevel: 'RepeatableRead' })
    return { items: items.map(publicSong), total, page, limit }
  })
  app.get('/albums', { schema: { tags: ['公開內容'], summary: '已發布歌曲的專輯' } }, async () =>
    db.album.findMany({ where: { artist, songs: { some: published } }, select: { id: true, title: true }, orderBy: { title: 'asc' } }))
  app.get('/songs/:id', detailOptions('歌曲詳情', 'id', 'uuid'), async req => {
    const { id: songId } = idParam.parse(req.params)
    const result = await db.song.findFirst({ where: { ...published, id: songId }, include: { ...songInclude, videos: { where: { official: true } } } })
    if (!result) throw notFound()
    return publicSong(result)
  })
  app.get('/songs/:id/chants', detailOptions('歌曲應援版本', 'id', 'uuid'), async req => {
    const { id: songId } = idParam.parse(req.params)
    const song = await db.song.findFirst({ where: { ...published, id: songId }, select: { id: true } })
    if (!song) throw notFound()
    const items = await db.chantVersion.findMany({
      where: { status: 'PUBLISHED', songVideo: { songId, official: true, song: published } },
      include: { songVideo: true, cues: { orderBy: { startMs: 'asc' } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    })
    return { items }
  })
  app.get('/home', { schema: { tags: ['公開內容'], summary: '首頁精選' } }, async () => {
    const now = new Date()
    const [news, concerts, songs, video, next, heroSetting, venues] = await Promise.all([
      db.news.findMany({ where: published, ...newsFields, orderBy: newsOrder, take: 3 }),
      db.concert.findMany({
        where: { ...published, OR: [{ startsAt: { gte: now } }, { startsAt: null, localDate: { not: null } }] },
        ...concertFields, orderBy: concertOrder
      }),
      db.song.findMany({ where: { ...published, featured: true }, include: songInclude, orderBy: { title: 'asc' }, take: 3 }),
      db.songVideo.findFirst({
        where: { official: true, publishedAt: { lte: now }, song: published },
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }]
      }),
      db.ticketSale.findFirst({
        where: { status: 'ANNOUNCED', startsAt: { gt: now }, concert: published },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], include: { concert: concertFields }
      }),
      db.homeHero.findUnique({ where: { id: 'home' }, select: {
        desktopX: true, desktopY: true, mobileX: true, mobileY: true, media: mediaSelection,
      } }),
      db.venue.findMany({
        where: { concerts: { some: published } }, select: {
          country: true, city: true,
          concerts: { where: { ...published, isDemo: false, tour: { isDemo: false } }, take: 1, select: { id: true } },
        },
        orderBy: [{ country: 'asc' }, { city: 'asc' }],
      }),
    ])
    let nextSale = null
    if (next) {
      const { concert, ...ticket } = next
      nextSale = { concert: publicConcert(concert, now), ticket }
    }
    const { media: heroAsset, ...crop } = heroSetting ?? { media: null }
    const media = publicMedia(heroAsset, 'hero')
    const hasRealStops = venues.some(place => place.concerts.length)
    const countries = new Map<string, Set<string>>()
    for (const { country, city, concerts } of venues) {
      if (hasRealStops && !concerts.length) continue
      const cities = countries.get(country) ?? new Set<string>()
      cities.add(city)
      countries.set(country, cities)
    }
    const upcoming = concerts.map(row => publicConcert(row, now)).filter(row =>
      row.startsAt || (row.calendarDate && row.calendarDate >= concertDate(now, null, row.venue.timeZone)!)
    ).sort((a, b) => (a.startsAt?.toISOString() ?? a.calendarDate ?? '').localeCompare(b.startsAt?.toISOString() ?? b.calendarDate ?? ''))
    return {
      news: news.map(publicNews), concerts: upcoming.slice(0, 2), songs: songs.map(publicSong), video, nextSale,
      hero: media ? { ...crop, media } : null,
      countries: Array.from(countries, ([country, cities]) => ({ country, cities: [...cities], isDemo: !hasRealStops })),
    }
  })
}
