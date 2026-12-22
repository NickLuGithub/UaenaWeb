'use client'

import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import { ticketLabels, type ConcertItem } from '@uaena/shared'
import { CountryFlag } from '../country-flag'
import { LanguageText } from '../language-text'
import { MediaImage } from '../media-image'
import { calendarDateLabel } from '../../lib/calendar'
import { countryLabel } from '../../lib/time'
import { Badge, Countdown, DataState, External, LocalTime, PageTitle, TimePair } from '../common'

export function ConcertDetails({ item, now }: { item: ConcertItem; now?: number }) {
  return <>
  <section className="detail-panel concert-detail">
    <div className="item-meta"><CountryFlag code={item.venue.country} /><Badge>{item.tour.title}</Badge>{(item.isDemo || item.tour.isDemo) && <Badge kind="demo">DEMO · 示範場次</Badge>}</div>
    <PageTitle title={item.title}><LanguageText text={item.venue.name} /> · <LanguageText text={item.venue.city} /> · {countryLabel(item.venue.country)}</PageTitle>
    <MediaImage asset={item.poster} className="concert-poster" sizes="(max-width: 600px) 100vw, 440px" />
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
        <p className="muted">更新於 <LocalTime instant={item.updatedAt} /></p>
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
        <p>票價 · <span className="tabular-nums">{ticket.priceMin || ticket.priceMax ? `${ticket.currency} ${[ticket.priceMin, ticket.priceMax].filter(Boolean).join('–')}` : '尚未公布'}</span></p>
        {ticket.url && <External href={ticket.url}>官方購票連結</External>}
        {ticket.startsAt && ticket.status === 'ANNOUNCED' && <Countdown instant={ticket.startsAt} initialNow={now} compact />}
      </div></div>
    </article>)}
  </section>
  </>
}
