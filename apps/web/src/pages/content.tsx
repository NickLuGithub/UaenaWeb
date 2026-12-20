import { useQuery } from '@tanstack/react-query'
import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'
import { categories, ticketLabels, type Category, type ConcertItem, type NewsItem, type Page, type Song } from '@uaena/shared'
import { api, params } from '../lib/api'
import { countryLabel, formatTime } from '../lib/time'
import { calendarDateLabel } from '../lib/calendar'
import { BackLink, Badge, Countdown, DataState, External, PageTitle, Pagination, SearchBox, TimePair } from '../components/common'
import { NewsRow, SongCard } from './home'

function useFilters() {
  const [search, setSearch] = useSearchParams()
  const page = Math.max(1, Math.min(10000, Number(search.get('page')) || 1))
  const update = (key: string, value: string) => setSearch(previous => {
    const next = new URLSearchParams(previous)
    if (key !== 'page') next.delete('page')
    if (key === 'country') next.delete('city')
    if (value) next.set(key, value)
    else next.delete(key)
    return next
  }, { replace: key === 'q' })
  return { search, page, update, go: (value: number) => update('page', String(value)) }
}

export function NewsList() {
  const { search, page, update, go } = useFilters()
  const q = search.get('q') ?? ''
  const category = search.get('category') ?? ''
  const filter = params({ q, category, page })
  const result = useQuery({ queryKey: ['news', filter], queryFn: ({ signal }) => api<Page<NewsItem>>(`/news?${filter}`, { signal }) })
  return <div className="container interior">
    <PageTitle title="最新消息">追蹤 IU 的官方公告、音樂與活動消息。</PageTitle>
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
export function NewsDetail() {
  const { slug } = useParams()
  const result = useQuery({ queryKey: ['news-detail', slug], queryFn: ({ signal }) => api<NewsItem>(`/news/${encodeURIComponent(slug ?? '')}`, { signal }) })
  const article = result.data
  return <div className="container interior narrow"><BackLink to="/news">返回最新消息</BackLink>
    {!article ? <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} /> :
      <article className="detail-panel">
        <div className="item-meta"><Badge>{categories[article.category as Category]}</Badge>{article.isDemo && <Badge kind="demo">DEMO</Badge>}</div>
        <PageTitle title={article.title}>{article.summary}</PageTitle>
        <dl className="metadata-grid">
          <div><dt>發布時間</dt><dd>{formatTime(article.publishedAt)}</dd></div>
          <div><dt>更新時間</dt><dd>{formatTime(article.updatedAt)}</dd></div>
          <div><dt>原文語言</dt><dd>{new Intl.DisplayNames(['zh-TW'], { type: 'language' }).of(article.originalLanguage) ?? article.originalLanguage}</dd></div>
        </dl>
        <div className="article-body">{article.body}</div>
        <External href={article.sourceUrl}>原始來源 · {article.source.name}</External>
      </article>}
  </div>
}

export function ConcertDetail() {
  const { id } = useParams()
  const result = useQuery({ queryKey: ['concert-detail', id], queryFn: ({ signal }) => api<ConcertItem>(`/concerts/${encodeURIComponent(id ?? '')}`, { signal }) })
  const item = result.data
  return <div className="container interior narrow"><BackLink to="/concerts">返回巡迴演唱會</BackLink>
    {!item ? <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} /> : <>
      <section className="detail-panel">
        <div className="item-meta"><Badge>{item.tour.title}</Badge>{(item.isDemo || item.tour.isDemo) && <Badge kind="demo">DEMO · 示範場次</Badge>}</div>
        <PageTitle title={item.title}>{item.venue.name} · {item.venue.city} · {countryLabel(item.venue.country)}</PageTitle>
        <div className="detail-columns">
          <div><h2><CalendarDays size={19} />演出時間</h2>
            {item.startsAt ? <TimePair instant={item.startsAt} timeZone={item.venue.timeZone} />
              : item.calendarDate ? <p>{calendarDateLabel(item.calendarDate)} · 開演時間待公布</p>
              : <p className="muted">日期待公布</p>}
          </div>
          <div><h2><MapPin size={19} />活動規則</h2>
            <p>實名制 · {item.realNameRequired === null ? '尚未公布' : item.realNameRequired ? '需要' : '無需'}</p>
            {item.rulesUrl && <External href={item.rulesUrl}>官方規則</External>}
            {(item.sourceUrl ?? item.tour.sourceUrl) && <External href={(item.sourceUrl ?? item.tour.sourceUrl)!}>原始來源</External>}
            <p className="muted">更新於 {formatTime(item.updatedAt)}</p>
          </div>
        </div>
      </section>
      <section className="stack ticket-list"><h2 className="section-inline"><Ticket size={23} /> 售票階段</h2>
        {item.ticketSales.length === 0 && <DataState empty="目前沒有已公布的售票階段" />}
        {item.ticketSales.map(ticket => <article className="detail-panel" key={ticket.id}>
          <div className="section-heading"><h3>{ticket.name}</h3><Badge>{ticketLabels[ticket.status]}</Badge></div>
          <div className="detail-columns"><div>
            <p className="muted">開賣時間</p><TimePair instant={ticket.startsAt} timeZone={item.venue.timeZone} />
            {ticket.endsAt && <><p className="muted">結束時間</p><TimePair instant={ticket.endsAt} timeZone={item.venue.timeZone} /></>}
          </div><div>
            <p>售票平台 · {ticket.platform ?? '尚未公布'}</p>
            <p>票價 · {ticket.priceMin || ticket.priceMax ? `${ticket.currency} ${[ticket.priceMin, ticket.priceMax].filter(Boolean).join('–')}` : '尚未公布'}</p>
            {ticket.url && <External href={ticket.url}>官方購票連結</External>}
            {ticket.startsAt && ticket.status === 'ANNOUNCED' && <Countdown instant={ticket.startsAt} compact />}
          </div></div>
        </article>)}
      </section>
    </>}
  </div>
}

export function SongList() {
  const { search, page, update, go } = useFilters()
  const q = search.get('q') ?? ''
  const albumId = search.get('albumId') ?? ''
  const filter = params({ q, albumId, page })
  const albums = useQuery({ queryKey: ['albums'], queryFn: ({ signal }) => api<{ id: string; title: string }[]>('/albums', { signal }) })
  const result = useQuery({ queryKey: ['songs', filter], queryFn: ({ signal }) => api<Page<Song>>(`/songs?${filter}`, { signal }) })
  return <div className="container interior">
    <PageTitle title="應援練習">選一首喜歡的歌，跟著影片掌握開口的時機。</PageTitle>
    <div className="filter-bar">
      <SearchBox value={q} onChange={value => update('q', value)} label="搜尋歌曲或專輯" />
      <label className="filter-select">專輯<select value={albumId} onChange={e => update('albumId', e.target.value)}>
        <option value="">所有專輯</option>{albums.data?.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}
      </select></label>
    </div>
    {albums.error && <DataState error={albums.error} retry={() => void albums.refetch()} />}
    {result.data?.items.length ? <div className="card-grid">{result.data.items.map((song, index) => <SongCard key={song.id} song={song} index={index} />)}</div> : <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} empty="找不到符合條件的歌曲" />}
    {result.data && <Pagination page={page} total={result.data.total} limit={result.data.limit} go={go} />}
  </div>
}
