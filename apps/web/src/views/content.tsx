'use client'

import { useQuery } from '@tanstack/react-query'
import { artist, categories } from '@uaena/shared'
import { readApi } from '../lib/api'
import { albumQuery, newsQuery, pageNumber, songQuery } from '../lib/read-queries'
import { useSearch } from '../lib/use-search'
import { DataState, PageTitle, Pagination, SearchBox } from '../components/common'
import { NewsRow, SongCard } from './home'

function useFilters() {
  const { search, changeSearch } = useSearch()
  const page = pageNumber(search)
  const update = (key: string, value: string) => changeSearch(next => {
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
  }, key === 'q')
  return { search, page, update, go: (value: number) => update('page', String(value)) }
}

export function NewsList() {
  const { search, page, update, go } = useFilters()
  const q = search.get('q') ?? ''
  const category = search.get('category') ?? ''
  const result = useQuery(newsQuery(readApi, search))
  return <div className="container interior editorial-page">
    <PageTitle title="最新消息">追蹤 {artist.name} 的官方公告、音樂與活動消息。</PageTitle>
    <div className="filter-bar">
      <SearchBox label="搜尋新聞關鍵字" value={q} onChange={value => update('q', value)} />
      <label className="filter-select">分類<select value={category} onChange={e => update('category', e.target.value)}>
        <option value="">所有分類</option>{Object.entries(categories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
    </div>
    {result.data?.items.length ? <div className="news-list">{result.data.items.map(item => <NewsRow key={item.id} item={item} />)}</div> : <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} empty="找不到符合條件的消息" />}
    {result.data && <Pagination page={page} total={result.data.total} limit={result.data.limit} go={go} />}
  </div>
}
export function SongList() {
  const { search, page, update, go } = useFilters()
  const q = search.get('q') ?? ''
  const albumId = search.get('albumId') ?? ''
  const albums = useQuery(albumQuery(readApi))
  const result = useQuery(songQuery(readApi, search))
  return <div className="container interior track-page">
    <PageTitle title="應援練習">選一首喜歡的歌，跟著影片掌握開口的時機。</PageTitle>
    <div className="filter-bar">
      <SearchBox value={q} onChange={value => update('q', value)} label="搜尋歌曲或專輯" />
      <label className="filter-select">專輯<select value={albumId} onChange={e => update('albumId', e.target.value)}>
        <option value="">所有專輯</option>{albums.data?.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}
      </select></label>
    </div>
    {albums.error && <DataState error={albums.error} retry={() => void albums.refetch()} />}
    {result.data?.items.length ? <div className="card-grid">{result.data.items.map(song => <SongCard key={song.id} song={song} />)}</div> : <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} empty="找不到符合條件的歌曲" />}
    {result.data && <Pagination page={page} total={result.data.total} limit={result.data.limit} go={go} />}
  </div>
}
