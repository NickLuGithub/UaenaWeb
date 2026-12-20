import { useQuery } from '@tanstack/react-query'
import { CalendarDays, LayoutList } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { concertSaleLabels, type ConcertFilterOptions, type ConcertItem, type Page } from '@uaena/shared'
import { api, params } from '../lib/api'
import { todayDate, validMonth } from '../lib/calendar'
import { ConcertCalendar } from '../components/concerts/concert-calendar'
import { ConcertAgendaRow } from '../components/concerts/concert-event'
import { CountryFilter } from '../components/concerts/country-filter'
import { DataState, PageTitle, Pagination, SearchBox } from '../components/common'
import { ConcertCard } from './home'
import './concerts.css'

async function fetchConcertPages(filter: string, signal: AbortSignal) {
  const url = new URLSearchParams(filter)
  url.set('limit', '50')
  const events: ConcertItem[] = []
  for (let page = 1; page <= 10000; page += 1) {
    url.set('page', String(page))
    const result = await api<Page<ConcertItem>>(`/concerts?${url}`, { signal })
    events.push(...result.items)
    if (!result.items.length || events.length >= result.total) break
  }
  return events
}

export function ConcertList() {
  const [search, setSearch] = useSearchParams()
  const view = search.get('view') === 'list' ? 'list' : 'calendar'
  const requestedMonth = search.get('month') ?? ''
  const month = validMonth(requestedMonth) ? requestedMonth : todayDate().slice(0, 7)
  const q = search.get('q') ?? ''
  const country = search.get('country') ?? ''
  const city = search.get('city') ?? ''
  const tourId = search.get('tourId') ?? ''
  const saleStatus = search.get('saleStatus') ?? ''
  const page = Math.max(1, Math.min(10000, Math.trunc(Number(search.get('page'))) || 1))
  const filters = { country, city, q, tourId, saleStatus }

  function update(key: string, value: string) {
    setSearch(previous => {
      const next = new URLSearchParams(previous)
      if (!['view', 'month', 'page'].includes(key)) next.delete('page')
      if (key === 'country') next.delete('city')
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: key === 'q' })
  }

  const options = useQuery({
    queryKey: ['concert-filter-options'], queryFn: async ({ signal }) => {
      const [locations, tours] = await Promise.all([
        api<ConcertFilterOptions['locations']>('/concert-filters', { signal }),
        api<ConcertFilterOptions['tours']>('/concert-tours', { signal }),
      ])
      return { locations, tours }
    },
  })
  const listFilter = params({ ...filters, page })
  const monthFilter = params({ ...filters, month })
  const undatedFilter = params({ ...filters, schedule: 'undated' })
  const list = useQuery({
    queryKey: ['concerts', listFilter], enabled: view === 'list', refetchInterval: 60_000,
    queryFn: ({ signal }) => api<Page<ConcertItem>>(`/concerts?${listFilter}`, { signal }),
  })
  const calendar = useQuery({
    queryKey: ['concert-calendar', monthFilter], enabled: view === 'calendar', refetchInterval: 60_000,
    queryFn: ({ signal }) => fetchConcertPages(monthFilter, signal),
  })
  const undated = useQuery({
    queryKey: ['concert-undated', undatedFilter], enabled: view === 'calendar', refetchInterval: 60_000,
    queryFn: ({ signal }) => fetchConcertPages(undatedFilter, signal),
  })
  const countries = [...new Set(options.data?.locations.map(location => location.country) ?? [])]
  const cities = [...new Set(options.data?.locations.filter(location => !country || location.country === country).map(location => location.city) ?? [])]

  return <div className="container interior concerts-page">
    <div className="concert-page-header">
      <PageTitle title="巡迴演唱會">查詢場次、場館與各階段售票時間。</PageTitle>
      <div className="concert-view-control" role="group" aria-label="演唱會檢視">
        <button type="button" aria-pressed={view === 'calendar'} onClick={() => update('view', 'calendar')}>
          <CalendarDays size={16} aria-hidden />月曆檢視
        </button>
        <button type="button" aria-pressed={view === 'list'} onClick={() => update('view', 'list')}>
          <LayoutList size={16} aria-hidden />列表檢視
        </button>
      </div>
    </div>
    <div className="filter-bar concert-filter-bar">
      <SearchBox label="搜尋演唱會" value={q} onChange={value => update('q', value)} />
      <CountryFilter value={country} countries={countries} onChange={value => update('country', value)} />
      <select aria-label="城市" value={city} onChange={event => update('city', event.target.value)}>
        <option value="">全部城市</option>{cities.map(value => <option key={value}>{value}</option>)}
      </select>
      <select aria-label="巡演" value={tourId} onChange={event => update('tourId', event.target.value)}>
        <option value="">全部巡演</option>
        {options.data?.tours.map(tour => <option key={tour.id} value={tour.id}>{tour.title}</option>)}
      </select>
      <select aria-label="售票狀態" value={saleStatus} onChange={event => update('saleStatus', event.target.value)}>
        <option value="">全部售票狀態</option>
        {Object.entries(concertSaleLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
    {options.error && <DataState error={options.error} retry={() => void options.refetch()} />}
    {view === 'calendar' ? <>
      {calendar.error && <DataState error={calendar.error} retry={() => void calendar.refetch()} />}
      <ConcertCalendar month={month} onNavigate={value => update('month', value)}
        events={calendar.data ?? []} pending={calendar.isPending} />
      {undated.error && <DataState error={undated.error} retry={() => void undated.refetch()} />}
      {Boolean(undated.data?.length) && <section className="concert-agenda-section" aria-labelledby="concert-undated-heading">
        <h2 id="concert-undated-heading">日期待公布</h2>
        <div className="concert-agenda-list">{undated.data?.map(event => <ConcertAgendaRow key={event.id} event={event} />)}</div>
      </section>}
    </> : <>
      {list.data?.items.length ? <div className="card-grid">
        {list.data.items.map(item => <ConcertCard key={item.id} item={item} showSaleStatus />)}
      </div> : <DataState loading={list.isPending} error={list.error} retry={() => void list.refetch()} empty="找不到符合條件的場次" />}
      {list.data && <Pagination page={page} total={list.data.total} limit={list.data.limit} go={value => update('page', String(value))} />}
    </>}
  </div>
}
