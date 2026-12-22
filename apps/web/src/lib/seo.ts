import 'server-only'
import type { Metadata } from 'next'
import { artist, type ConcertItem } from '@uaena/shared'
import { calendarDateLabel } from './calendar'
import { countryLabel } from './time'
import { publicOrigin, siteIndexable } from './deployment'
import type { Search } from './read-queries'

export const siteName = 'UAENA HUB'
export const siteDescription = `UAENA HUB 是 ${artist.name} 的非官方粉絲基地，收錄消息、巡演資訊與互動應援練習。`
export const shareSize = { width: 1200, height: 630 } as const
export const publicPaths = ['/', '/news', '/concerts', '/fan-chant'] as const

export function absoluteUrl(path: string) {
  const origin = publicOrigin()
  return origin ? new URL(path, origin).toString() : undefined
}

export function pageMetadata({
  title, description, path, noindex, article, image = '/og-image',
}: {
  title: string; description: string; path: string; noindex?: boolean; article?: boolean; image?: string
}): Metadata {
  const fullTitle = `${title} · ${siteName}`
  const url = absoluteUrl(path)
  const imageUrl = image && absoluteUrl(image)
  return {
    title: fullTitle,
    description,
    alternates: { canonical: url },
    robots: siteIndexable() && !noindex ? undefined : { index: false },
    openGraph: {
      title: fullTitle, description, url, siteName, locale: 'zh_TW', type: article ? 'article' : 'website',
      images: imageUrl ? [{ url: imageUrl, ...shareSize, alt: title }] : undefined,
    },
    twitter: { card: imageUrl ? 'summary_large_image' : 'summary', title: fullTitle, description, images: imageUrl ? [imageUrl] : undefined },
  }
}

const filterKeys = new Set(['q', 'category', 'albumId', 'country', 'city', 'tourId', 'saleStatus', 'view', 'month', 'page'])

export function listMetadata(title: string, description: string, path: string, search: Search) {
  const noindex = Object.entries(search).some(([key, value]) => filterKeys.has(key) && Boolean(value))
  return pageMetadata({ title, description, path, noindex, image: `/og-image?section=${path.slice(1)}` })
}

export function concertDescription(item: ConcertItem) {
  const demo = item.isDemo || item.tour.isDemo ? 'DEMO · 示範場次。' : ''
  return `${demo}${item.venue.city} · ${countryLabel(item.venue.country)} · ${item.venue.name} · ${item.calendarDate ? calendarDateLabel(item.calendarDate) : '日期待公布'}。查看演出時間、活動規則及各階段售票資訊。`
}
