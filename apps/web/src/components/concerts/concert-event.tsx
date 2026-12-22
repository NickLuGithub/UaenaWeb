import { useEffect, useRef } from 'react'
import { ArrowUpRight, ChevronRight, Info, MapPin, X } from 'lucide-react'
import Link from 'next/link'
import { concertSaleLabels, type ConcertItem } from '@uaena/shared'
import { countryLabel, formatTime } from '../../lib/time'
import { calendarDateLabel } from '../../lib/calendar'
import { Badge, TimePair } from '../common'
import { LanguageText } from '../language-text'
import { CountryFlag } from '../country-flag'
import { Button } from '../ui/button'

export function SaleBadge({ status }: { status: ConcertItem['saleStatus'] }) {
  return <span className={`concert-sale concert-sale-${status.toLowerCase()}`}>{concertSaleLabels[status]}</span>
}

function eventTime(event: ConcertItem) {
  if (!event.startsAt) return event.calendarDate ? '時間待公布' : '日期待公布'
  return new Intl.DateTimeFormat('zh-TW', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: event.venue.timeZone,
  }).format(new Date(event.startsAt))
}

export function ConcertCalendarEvent({ event, onInfo }: { event: ConcertItem; onInfo: () => void }) {
  const tooltip = [
    event.title, `${countryLabel(event.venue.country)} · ${event.venue.city}`, event.venue.name,
    event.startsAt ? formatTime(event.startsAt, event.venue.timeZone) : `${event.calendarDate} · 時間待公布`,
    concertSaleLabels[event.saleStatus],
  ].join('\n')

  return <div className="concert-calendar-event">
    <Link prefetch={false} href={`/concerts/${event.id}`} className="concert-calendar-event-link" title={tooltip} aria-label={event.title}>
      <span className="concert-calendar-event-city">
        <CountryFlag code={event.venue.country} /><strong>{event.venue.city}</strong>
      </span>
      <span className="concert-calendar-event-title">{(event.isDemo || event.tour.isDemo) && <b>DEMO </b>}<LanguageText text={event.title} /></span>
      <span className="concert-calendar-event-meta">
        <span className="tabular-nums">{eventTime(event)}</span><SaleBadge status={event.saleStatus} />
      </span>
    </Link>
    <button type="button" className="concert-calendar-event-info"
      onClick={onInfo} aria-label={`場次資訊 · ${event.title}`} aria-haspopup="dialog">
      <Info size={14} aria-hidden />
    </button>
  </div>
}

export function ConcertAgendaRow({ event }: { event: ConcertItem }) {
  return <Link prefetch={false} href={`/concerts/${event.id}`} className="concert-agenda-row">
    <div className="concert-agenda-name">
      <div className="concert-agenda-location"><CountryFlag code={event.venue.country} />{event.venue.city}</div>
      <h3><LanguageText text={event.title} /></h3>
      <p><LanguageText text={event.venue.name} /></p>
    </div>
    <div className="concert-agenda-time">
      <span className="tabular-nums">{eventTime(event)}</span><SaleBadge status={event.saleStatus} />
      {(event.isDemo || event.tour.isDemo) && <Badge kind="demo">DEMO</Badge>}
    </div>
    <ChevronRight className="row-arrow" size={16} aria-hidden />
  </Link>
}

export function ConcertEventDialog({ event, onClose }: { event: ConcertItem; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return <dialog ref={dialog} className="concert-event-dialog" aria-labelledby="concert-event-title"
    onClose={onClose} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
    <article>
      <div className="concert-dialog-top">
        <div className="concert-agenda-location"><CountryFlag code={event.venue.country} />
          <span>{countryLabel(event.venue.country)} · {event.venue.city}</span>
          {(event.isDemo || event.tour.isDemo) && <Badge kind="demo">DEMO</Badge>}
        </div>
        <button type="button" className="icon-button" aria-label="關閉場次資訊" onClick={() => dialog.current?.close()} autoFocus>
          <X size={17} aria-hidden />
        </button>
      </div>
      <h2 id="concert-event-title"><LanguageText text={event.title} /></h2>
      <p className="concert-dialog-venue"><MapPin size={16} aria-hidden />{event.venue.name}</p>
      {event.startsAt ? <TimePair instant={event.startsAt} timeZone={event.venue.timeZone} />
        : <p>{event.calendarDate ? `${calendarDateLabel(event.calendarDate)} · 開演時間待公布` : '演出日期待公布'}</p>}
      <div className="concert-dialog-actions">
        <SaleBadge status={event.saleStatus} />
        <Button asChild><Link prefetch={false} href={`/concerts/${event.id}`}>查看詳情<ArrowUpRight size={15} aria-hidden /></Link></Button>
      </div>
    </article>
  </dialog>
}
