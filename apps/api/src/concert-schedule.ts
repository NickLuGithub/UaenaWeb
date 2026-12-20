import type { ConcertSaleStatus, TicketSale } from '@uaena/shared'

const formatters = new Map<string, Intl.DateTimeFormat>()

export function concertDate(startsAt: Date | null, localDate: Date | null, timeZone: string) {
  if (!startsAt) return localDate?.toISOString().slice(0, 10) ?? null

  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      calendar: 'gregory', numberingSystem: 'latn',
    })
    formatters.set(timeZone, formatter)
  }
  const parts = Object.fromEntries(formatter.formatToParts(startsAt).map(part => [part.type, part.value]))
  return `${parts.year?.padStart(4, '0')}-${parts.month}-${parts.day}`
}

export function concertMonthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00Z`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + 1)
  // UTC 兩側各保留一天，涵蓋場館時區跨日的場次。查詢後再以當地日期比對月份。
  const day = 86_400_000
  return { start, end, early: new Date(start.valueOf() - day), late: new Date(end.valueOf() + day) }
}

type Sale = { status: TicketSale['status']; startsAt: Date | null; endsAt: Date | null }

export function concertSaleStatus(sales: readonly Sale[], now: Date): ConcertSaleStatus {
  const statuses = new Set(sales.map(({ status, startsAt, endsAt }) => {
    if (status === 'SOLD_OUT' || status === 'CLOSED' || status === 'POSTPONED') return status
    if (endsAt && endsAt <= now) return 'CLOSED'
    if (startsAt && startsAt > now) return 'UPCOMING'
    if (status === 'OPEN' || (startsAt && endsAt)) return 'OPEN'
    return startsAt ? 'ANNOUNCED' : 'UPCOMING'
  }))
  const priority = ['OPEN', 'ANNOUNCED', 'UPCOMING', 'SOLD_OUT', 'POSTPONED', 'CLOSED'] as const
  return priority.find(status => statuses.has(status)) ?? 'UPCOMING'
}
