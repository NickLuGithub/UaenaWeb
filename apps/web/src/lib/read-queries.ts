import type { ConcertFilterOptions, ConcertItem, HomeData, NewsItem, Page, Song } from '@uaena/shared'
import { params } from './api'
import { validMonth } from './calendar'

type Read = <T>(path: string, signal?: AbortSignal) => Promise<T>

export type Search = Record<string, string | string[] | undefined>
export function searchParams(search: Search) {
  const result = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) result.set(key, typeof value === 'string' ? value : value[0] ?? '')
  }
  return result
}

export function pageNumber(search: URLSearchParams) {
  return Math.max(1, Math.min(10000, Math.trunc(Number(search.get('page'))) || 1))
}

export const readHome = (read: Read) => ({
  queryKey: ['home'],
  queryFn: ({ signal }: { signal: AbortSignal }) => read<HomeData>('/home', signal),
})

export function newsQuery(read: Read, search: URLSearchParams) {
  const filter = params({ q: search.get('q') ?? '', category: search.get('category') ?? '', page: pageNumber(search) })
  return {
    queryKey: ['news', filter],
    queryFn: ({ signal }: { signal: AbortSignal }) => read<Page<NewsItem>>(`/news?${filter}`, signal),
  }
}

export function songQuery(read: Read, search: URLSearchParams) {
  const filter = params({ q: search.get('q') ?? '', albumId: search.get('albumId') ?? '', page: pageNumber(search) })
  return {
    queryKey: ['songs', filter],
    queryFn: ({ signal }: { signal: AbortSignal }) => read<Page<Song>>(`/songs?${filter}`, signal),
  }
}

export const albumQuery = (read: Read) => ({
  queryKey: ['albums'],
  queryFn: ({ signal }: { signal: AbortSignal }) => read<{ id: string; title: string }[]>('/albums', signal),
})

export const concertOptions = (read: Read) => ({
  queryKey: ['concert-filter-options'],
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const [locations, tours] = await Promise.all([
      read<ConcertFilterOptions['locations']>('/concert-filters', signal),
      read<ConcertFilterOptions['tours']>('/concert-tours', signal),
    ])
    return { locations, tours }
  },
})

async function fetchConcertPages(read: Read, filter: string, signal: AbortSignal) {
  const url = new URLSearchParams(filter)
  url.set('limit', '50')
  const events: ConcertItem[] = []
  for (let page = 1; page <= 10000; page += 1) {
    url.set('page', String(page))
    const result = await read<Page<ConcertItem>>(`/concerts?${url}`, signal)
    events.push(...result.items)
    if (!result.items.length || events.length >= result.total) break
  }
  return events
}

export function concertQueries(read: Read, search: URLSearchParams, today: string) {
  const view = search.get('view') === 'list' ? 'list' : 'calendar'
  const requestedMonth = search.get('month') ?? ''
  const month = validMonth(requestedMonth) ? requestedMonth : today.slice(0, 7)
  const filters = {
    country: search.get('country') ?? '', city: search.get('city') ?? '', q: search.get('q') ?? '',
    tourId: search.get('tourId') ?? '', saleStatus: search.get('saleStatus') ?? '',
  }
  const listFilter = params({ ...filters, page: pageNumber(search) })
  const monthFilter = params({ ...filters, month })
  const undatedFilter = params({ ...filters, schedule: 'undated' })
  return {
    view, month, filters,
    list: {
      queryKey: ['concerts', listFilter],
      queryFn: ({ signal }: { signal: AbortSignal }) => read<Page<ConcertItem>>(`/concerts?${listFilter}`, signal),
    },
    calendar: {
      queryKey: ['concert-calendar', monthFilter],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchConcertPages(read, monthFilter, signal),
    },
    undated: {
      queryKey: ['concert-undated', undatedFilter],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchConcertPages(read, undatedFilter, signal),
    },
  }
}
