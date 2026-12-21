export { artist } from './artist'

export const categories = {
  OFFICIAL: '官方公告', MUSIC: '音樂', CONCERT: '演唱會', DRAMA: '戲劇', OTHER: '其他活動',
} as const
export const publicationLabels = { DRAFT: '草稿', REVIEW: '待審核', PUBLISHED: '已發布' } as const
export const ticketLabels = { ANNOUNCED: '已公布', OPEN: '販售中', SOLD_OUT: '已售完', CLOSED: '已結束', POSTPONED: '延期' } as const
export type Category = keyof typeof categories
export type Page<T> = { items: T[]; page: number; limit: number; total: number }
export type ApiErrorBody = { error: { code: string; message: string; requestId: string } }
export type NewsItem = {
  id: string; slug: string; title: string; summary: string; body: string; category: Category
  originalLanguage: string; sourceUrl: string; source: { name: string }; isDemo: boolean
  publishedAt: string | null; updatedAt: string
}
export type TicketSale = {
  id: string; name: string; platform: string | null; url: string | null
  startsAt: string | null; endsAt: string | null; priceMin: string | null; priceMax: string | null
  currency: string | null; status: keyof typeof ticketLabels
  announcementSource?: string
}
export const concertSaleLabels = {
  UPCOMING: '尚未售票', OPEN: '售票中', ANNOUNCED: '已公布', SOLD_OUT: '已售完', CLOSED: '已結束', POSTPONED: '延期',
} as const
export type ConcertSaleStatus = keyof typeof concertSaleLabels
export type ConcertItem = {
  id: string; title: string; startsAt: string | null; calendarDate: string | null; localDate: string | null
  saleStatus: ConcertSaleStatus; isDemo: boolean; updatedAt: string
  sourceUrl: string | null; rulesUrl: string | null; realNameRequired: boolean | null
  tour: { title: string; sourceUrl: string | null; isDemo: boolean }
  venue: { name: string; city: string; country: string; timeZone: string }
  ticketSales: TicketSale[]
}
export type ConcertFilterOptions = {
  locations: { country: string; city: string }[]; tours: { id: string; title: string }[]
}
export type Song = { id: string; title: string; koreanTitle: string | null; album: { id: string; title: string } | null; featured: boolean }
export type Video = { id: string; youtubeId: string; title: string; publishedAt: string | null }
export type ChantCue = { id: string; startMs: number; endMs: number; korean: string; romanization: string | null; mandarin: string | null }
export type ChantVersion = { id: string; name: string; isDemo: boolean; songVideo: Video; cues: ChantCue[] }
export type SessionInfo = { user: { id: string; email: string; role: string }; csrfToken: string }
export type HomeData = {
  news: NewsItem[]; concerts: ConcertItem[]; songs: Song[]; video: Video | null
  nextSale: { concert: ConcertItem; ticket: TicketSale } | null
}
