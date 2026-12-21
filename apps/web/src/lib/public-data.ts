import 'server-only'
import { cache } from 'react'
import type { ChantVersion, ConcertItem, NewsItem, Song } from '@uaena/shared'
import { id, slug } from '@uaena/validation'

export async function fetchPublic(path: string, init: RequestInit = {}) {
  const base = process.env.INTERNAL_API_ORIGIN ?? 'http://api:3000'
  return fetch(new URL(`/api/v1${path}`, base), {
    cache: 'no-store', signal: AbortSignal.timeout(8000), ...init,
  })
}

export async function publicDetail<T>(path: string): Promise<T | null> {
  const response = await fetchPublic(path)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`公開資料讀取失敗（${response.status}）`)
  return response.json()
}

export const getConcert = cache((value: string) =>
  id.safeParse(value).success ? publicDetail<ConcertItem>(`/concerts/${value.toLowerCase()}`) : null)

export const getNews = cache((value: string) =>
  slug.safeParse(value).success ? publicDetail<NewsItem>(`/news/${value}`) : null)

export const getSong = cache((value: string) =>
  id.safeParse(value).success ? publicDetail<Song>(`/songs/${value.toLowerCase()}`) : null)

export const getChants = cache((songId: string) =>
  publicDetail<{ items: ChantVersion[] }>(`/songs/${songId}/chants`))

export async function publicList<T>(path: string, signal?: AbortSignal): Promise<T> {
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000)
  const response = await fetchPublic(path, { signal: requestSignal })
  if (!response.ok) throw new Error(`公開資料讀取失敗（${response.status}）`)
  return response.json()
}
