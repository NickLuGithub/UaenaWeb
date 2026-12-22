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
  publishedAt: string | null; updatedAt: string; media?: PublicMedia | null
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
  poster?: PublicMedia | null
  ticketSales: TicketSale[]
}
export type ConcertFilterOptions = {
  locations: { country: string; city: string }[]; tours: { id: string; title: string }[]
}
export type Song = { id: string; title: string; koreanTitle: string | null; album: { id: string; title: string; cover?: PublicMedia | null } | null; featured: boolean }
export type Video = { id: string; youtubeId: string; title: string; publishedAt: string | null }
export type ChantCue = { id: string; startMs: number; endMs: number; korean: string; romanization: string | null; mandarin: string | null }
export type ChantVersion = { id: string; name: string; isDemo: boolean; songVideo: Video; cues: ChantCue[] }
export type SessionInfo = { user: { id: string; email: string; role: string }; csrfToken: string }
export type HomeData = {
  news: NewsItem[]; concerts: ConcertItem[]; songs: Song[]; video: Video | null
  hero: HomeHero | null; countries: { country: string; cities: string[]; isDemo: boolean }[]
  nextSale: { concert: ConcertItem; ticket: TicketSale } | null
}

export const mediaCategories = {
  PHOTO: '照片', NEWS: '新聞素材', CONCERT_POSTER: '演唱會海報', ALBUM_COVER: '專輯封面', DESIGN: '設計素材',
} as const
export const mediaSources = {
  UNKNOWN: '來源待確認', OWNER_PHOTO: '站長自行拍攝', USER_PROVIDED: '使用者授權提供',
  LICENSED_OFFICIAL: '已授權的官方素材', PUBLIC_DOMAIN: '公共領域', OPEN_LICENSE: '開放授權', LICENSED_DESIGN: '已授權的設計素材',
} as const
export const mediaReviews = { PENDING: '待審核', APPROVED: '已核准', REJECTED: '已駁回', DISABLED: '已停用' } as const
export const mediaSlotCategories = {
  hero: ['PHOTO', 'DESIGN'],
  news: ['PHOTO', 'NEWS', 'DESIGN'],
  concerts: ['CONCERT_POSTER'],
  albums: ['ALBUM_COVER'],
} satisfies Record<string, (keyof typeof mediaCategories)[]>
export type MediaSlot = keyof typeof mediaSlotCategories
export const mediaWidths = [480, 960, 1920] as const

export type PublicMedia = {
  id: string; altText: string; attribution: string | null; photographer: string | null
  sourceUrl: string | null; sourceType: keyof typeof mediaSources; width: number; height: number
  reviewStatus: 'APPROVED'; isAiGenerated: false
}
export type HeroCrop = { desktopX: number; desktopY: number; mobileX: number; mobileY: number }
export type HomeHero = HeroCrop & { media: PublicMedia }
export type MediaFields = {
  category: keyof typeof mediaCategories; sourceType: keyof typeof mediaSources
  reviewStatus: keyof typeof mediaReviews; isAiGenerated: boolean; altText: string
  sourceUrl: string | null; photographer: string | null; rightsHolder: string | null; licenseType: string | null
  licenseEvidence: string | null; licenseUrl: string | null; licenseScope: string | null; attribution: string | null
}
export type MediaTarget = { id: string; title: string }
export type AdminMedia = MediaFields & {
  id: string; fileName: string; mimeType: string; width: number; height: number; reviewedAt: string | null
  createdAt: string; updatedAt: string
  homeHero: HeroCrop | null; news: MediaTarget[]; concerts: MediaTarget[]; albums: MediaTarget[]
}
