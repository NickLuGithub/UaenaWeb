'use client'

import { useQuery } from '@tanstack/react-query'
import { CalendarDays, LayoutList } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { concertSaleLabels } from '@uaena/shared'
import { readApi } from '../lib/api'
import { todayDate } from '../lib/calendar'
import { concertOptions, concertQueries, pageNumber } from '../lib/read-queries'
import { useSearch } from '../lib/use-search'
import { ConcertCalendar } from '../components/concerts/concert-calendar'
import { ConcertAgendaRow } from '../components/concerts/concert-event'
import { CountryFilter } from '../components/concerts/country-filter'
import { DataState, PageTitle, Pagination, SearchBox } from '../components/common'
import { ConcertCard } from './home'

function subscribeToDate() { return () => {} }

export function ConcertList({ initialDate }: { initialDate: string }) {
  const { search, changeSearch } = useSearch()
  const today = useSyncExternalStore(subscribeToDate, todayDate, () => initialDate)
  const queries = concertQueries(readApi, search, today)
  const { view, month, filters: { q, country, city, tourId, saleStatus } } = queries
  const page = pageNumber(search)

  function update(key: string, value: string) {
    changeSearch(next => {
      if (!['view', 'month', 'page'].includes(key)) next.delete('page')
      if (key === 'country') next.delete('city')
      if (value) next.set(key, value)
      else next.delete(key)
    }, key === 'q')
  }

  const options = useQuery(concertOptions(readApi))
  const list = useQuery({ ...queries.list, enabled: view === 'list', refetchInterval: 60_000 })
  const calendar = useQuery({ ...queries.calendar, enabled: view === 'calendar', refetchInterval: 60_000 })
  const undated = useQuery({ ...queries.undated, enabled: view === 'calendar', refetchInterval: 60_000 })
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
      <ConcertCalendar month={month} today={today} onNavigate={value => update('month', value)}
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
