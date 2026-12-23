import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { ConcertItem } from '@uaena/shared'
import { countryLabel } from '../../lib/time'
import { calendarDateLabel, firstMonth, lastMonth, monthDays, shiftMonth, todayDate, validMonth } from '../../lib/calendar'
import { Button } from '../ui/button'
import { CountryFlag } from '../country-flag'
import { ConcertAgendaRow, ConcertCalendarEvent, ConcertEventDialog } from './concert-event'

const weekdays = ['日', '一', '二', '三', '四', '五', '六']

export function MonthJump({ month, onJump }: { month: string; onJump: (value: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const next = `${String(fields.get('year')).padStart(4, '0')}-${fields.get('month')}`
    if (validMonth(next)) onJump(next)
  }

  return <form className="calendar-jump" aria-label="跳轉指定年月" onSubmit={submit} key={month}>
    <input name="year" type="number" aria-label="年份" min="1" max="9999" defaultValue={month.slice(0, 4)} required />
    <select name="month" aria-label="月份" defaultValue={month.slice(5)}>
      {Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1).padStart(2, '0')}>{index + 1} 月</option>)}
    </select>
    <Button variant="outline" type="submit">跳轉</Button>
  </form>
}

export function ConcertCalendar({ month, today, onNavigate, events, pending }: {
  month: string; today: string; onNavigate: (month: string) => void; events: ConcertItem[]; pending: boolean
}) {
  const [selectedDate, selectDate] = useState<string>()
  const [preview, setPreview] = useState<ConcertItem>()
  const daySection = useRef<HTMLElement>(null)
  const byDate = new Map<string, ConcertItem[]>()
  for (const event of events) {
    if (!event.calendarDate) continue
    const day = byDate.get(event.calendarDate) ?? []
    day.push(event)
    byDate.set(event.calendarDate, day)
  }
  const dates = [...byDate.keys()].sort()
  const selected = selectedDate?.startsWith(month) ? selectedDate : undefined
  const selectedEvents = selected ? byDate.get(selected) ?? [] : []
  const heading = `${Number(month.slice(0, 4))} 年 ${Number(month.slice(5))} 月`

  function chooseDay(date: string) {
    selectDate(date)
    if (window.matchMedia('(max-width: 700px)').matches) {
      window.requestAnimationFrame(() => { daySection.current?.scrollIntoView({ block: 'nearest' }) })
    }
  }

  return <>
    <section className="concert-calendar" aria-labelledby="calendar-heading" aria-busy={pending}>
      <div className="calendar-toolbar">
        <div className="calendar-nav">
          <button className="icon-button" type="button" aria-label="上一個月" disabled={month === firstMonth}
            onClick={() => onNavigate(shiftMonth(month, -1))}><ChevronLeft size={19} aria-hidden /></button>
          <h2 id="calendar-heading" aria-live="polite">{heading}</h2>
          <button className="icon-button" type="button" aria-label="下一個月" disabled={month === lastMonth}
            onClick={() => onNavigate(shiftMonth(month, 1))}><ChevronRight size={19} aria-hidden /></button>
          <Button variant="outline" type="button" onClick={() => {
            const date = todayDate()
            selectDate(date)
            onNavigate(date.slice(0, 7))
          }}>返回今日</Button>
        </div>
        <MonthJump month={month} onJump={onNavigate} />
      </div>
      <div className="calendar-weekdays" aria-hidden>{weekdays.map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">
        {monthDays(month).map((entry, index) => {
          if (!entry) return <div key={`empty-${index}`} className="calendar-cell calendar-cell-empty" aria-hidden />
          const { date, day } = entry
          const matches = byDate.get(date) ?? []
          const flags = [...new Set(matches.map(event => event.venue.country))]
          return <div key={date} className={`calendar-cell ${matches.length ? 'calendar-cell-has-events' : ''}`}
            data-date={date} data-selected={selected === date || undefined}>
            <button className="calendar-day-button" type="button" aria-pressed={selected === date}
              aria-current={today === date ? 'date' : undefined} aria-controls="concert-day-agenda"
              aria-label={[calendarDateLabel(date), `${matches.length} 場`, ...flags.map(countryLabel)].join(' · ')} onClick={() => chooseDay(date)}>
              <span className="calendar-day-number">{day}</span>
              {matches.length > 1 && <span className="calendar-day-count" aria-hidden>{matches.length} 場</span>}
              <span className="calendar-mobile-flags" aria-hidden>
                {flags.slice(0, 2).map(code => <CountryFlag key={code} code={code} />)}
                {flags.length > 2 && <span>+{flags.length - 2}</span>}
              </span>
            </button>
            {matches.length > 0 && <div className="calendar-cell-events">
              {matches.slice(0, 2).map(event => <ConcertCalendarEvent key={event.id} event={event} onInfo={() => setPreview(event)} />)}
              {matches.length > 2 && <button type="button" className="calendar-more"
                aria-label={`顯示 ${date} 全部 ${matches.length} 場`} onClick={() => chooseDay(date)}>+{matches.length - 2} 場</button>}
            </div>}
          </div>
        })}
      </div>
    </section>
    <section id="concert-day-agenda" ref={daySection} className="concert-agenda-section" aria-labelledby="concert-day-heading" hidden={!selected}>
      {selected && <>
        <h2 id="concert-day-heading">{calendarDateLabel(selected)} · 當日場次</h2>
        {selectedEvents.length > 0 ? <div className="concert-agenda-list">
          {selectedEvents.map(event => <ConcertAgendaRow key={event.id} event={event} />)}
        </div> : <p className="concert-empty-line">{pending ? '載入當日場次…' : '這天沒有符合條件的場次'}</p>}
      </>}
    </section>
    <section className="concert-agenda-section" aria-labelledby="concert-month-agenda">
      <div className="concert-agenda-heading">
        <h2 id="concert-month-agenda"><CalendarDays size={20} aria-hidden />當月演出</h2>
        <span>{pending ? '載入場次…' : `${events.length} 場`}</span>
      </div>
      {dates.length > 0 ? <div className="concert-agenda-groups">{dates.map(date => <section className="concert-agenda-group" key={date}>
        <h3>{calendarDateLabel(date)}</h3>
        <div className="concert-agenda-list">{byDate.get(date)?.map(event => <ConcertAgendaRow key={event.id} event={event} />)}</div>
      </section>)}</div> : <p className="concert-empty-line">{pending ? '正在讀取當月演出' : '本月沒有符合條件的場次'}</p>}
    </section>
    {preview && <ConcertEventDialog event={preview} onClose={() => setPreview(undefined)} />}
  </>
}
