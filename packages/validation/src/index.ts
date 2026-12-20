import { z } from 'zod'

export const id = z.string().uuid()
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100)
export const query = z.string().trim().max(100).optional()
export const category = z.enum(['OFFICIAL', 'MUSIC', 'CONCERT', 'DRAMA', 'OTHER'])
export const publication = z.enum(['DRAFT', 'REVIEW', 'PUBLISHED'])
export const ticketStatus = z.enum(['ANNOUNCED', 'OPEN', 'SOLD_OUT', 'CLOSED', 'POSTPONED'])
export const country = z.string().regex(/^[A-Z]{2}$/)
export const youtubeId = z.string().regex(/^[A-Za-z0-9_-]{11}$/)
const text = z.string().trim().min(1).max(240)
const url = z.string().max(2000).url().refine(value => {
  const parsed = URL.parse(value)
  return parsed?.protocol === 'https:' && !parsed.username && !parsed.password
}, '請使用 HTTPS 網址')
const locale = z.string().max(40).refine(value => {
  try { return Intl.getCanonicalLocales(value).length === 1 } catch { return false }
}, '請輸入有效的語言代碼')
const instant = z.string().datetime({ offset: true }).nullable().default(null)
const price = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).nullable().default(null)
const cueMs = z.number().int().min(0).max(86_400_000)
export const timeZone = z.string().max(100).refine(value => {
  if (!/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+-]+)+$/.test(value) && value !== 'UTC') return false
  try { new Intl.DateTimeFormat('zh-TW', { timeZone: value }); return true } catch { return false }
}, '請輸入有效的 IANA 時區')

export const loginInput = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(1).max(256)
}).strict()
export const paging = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
})
export const newsQuery = paging.extend({ q: query, category: category.optional() }).strict()
export const concertSaleStatus = z.enum(['UPCOMING', 'OPEN', 'ANNOUNCED', 'SOLD_OUT', 'CLOSED', 'POSTPONED'])
export const concertQuery = paging.extend({
  country: country.optional(), city: query, q: query, tourId: id.optional(),
  saleStatus: concertSaleStatus.optional(),
  month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/).refine(value => value >= '0001-01' && value <= '9999-12').optional(),
  schedule: z.literal('undated').optional()
}).strict().refine(query => !(query.month && query.schedule), '月份與日期待公布條件須分開查詢')
export const songQuery = paging.extend({ q: query, albumId: id.optional() }).strict()

const resources = {
  sources: z.object({ name: text, url, active: z.boolean().default(true) }).strict(),
  news: z.object({
    sourceId: id, slug, title: text, summary: z.string().trim().min(1).max(1200),
    body: z.string().trim().min(1).max(30000), category, sourceUrl: url,
    status: publication.default('DRAFT'), originalLanguage: locale,
    publishedAt: instant, isDemo: z.boolean().default(false)
  }).strict(),
  tours: z.object({ title: text, sourceUrl: url.nullable().default(null), isDemo: z.boolean().default(false) }).strict(),
  venues: z.object({ name: text, city: text, country, timeZone }).strict(),
  concerts: z.object({
    tourId: id, venueId: id, title: text, startsAt: instant, localDate: z.iso.date().nullable().optional(), sourceUrl: url.nullable().default(null),
    rulesUrl: url.nullable().default(null), realNameRequired: z.boolean().nullable().default(null),
    status: publication.default('DRAFT'), isDemo: z.boolean().default(false)
  }).strict(),
  tickets: z.object({
    concertId: id, name: text, platform: text.nullable().default(null), url: url.nullable().default(null),
    startsAt: instant, endsAt: instant, priceMin: price, priceMax: price,
    currency: z.string().regex(/^[A-Z]{3}$/).nullable().default(null), status: ticketStatus.default('ANNOUNCED')
  }).strict().superRefine((sale, ctx) => {
    if (sale.startsAt && sale.endsAt && Date.parse(sale.endsAt) <= Date.parse(sale.startsAt)) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: '結束時間須晚於開始時間' })
    }
    if (sale.priceMin !== null && sale.priceMax !== null && Number(sale.priceMax) < Number(sale.priceMin)) {
      ctx.addIssue({ code: 'custom', path: ['priceMax'], message: '最高票價不得低於最低票價' })
    }
    if ((sale.priceMin !== null || sale.priceMax !== null) && !sale.currency) {
      ctx.addIssue({ code: 'custom', path: ['currency'], message: '請設定票價幣別' })
    }
  }),
  albums: z.object({ title: text }).strict(),
  songs: z.object({
    albumId: id.nullable().default(null), title: text, koreanTitle: text.nullable().default(null),
    status: publication.default('DRAFT'), featured: z.boolean().default(false)
  }).strict(),
  videos: z.object({ songId: id, youtubeId, title: text, official: z.boolean().default(false), publishedAt: instant }).strict(),
  versions: z.object({
    songVideoId: id, name: text, isDemo: z.boolean().default(true), status: publication.default('DRAFT')
  }).strict(),
  cues: z.object({
    versionId: id, startMs: cueMs, endMs: cueMs, korean: text,
    romanization: text.nullable().default(null), mandarin: text.nullable().default(null)
  }).strict().refine(cue => cue.endMs > cue.startMs, { path: ['endMs'], message: '結束毫秒須大於開始毫秒' }),
}
export const adminSchemas = resources
export type AdminResource = keyof typeof adminSchemas
export function isAdminResource(value: string): value is AdminResource {
  return Object.hasOwn(adminSchemas, value)
}
export function validCueOrder(cues: readonly { startMs: number; endMs: number }[]) {
  return cues.every((cue, index) => Number.isInteger(cue.startMs) && Number.isInteger(cue.endMs)
    && cue.startMs >= 0 && cue.endMs > cue.startMs && (cues[index - 1]?.endMs ?? 0) <= cue.startMs)
}
