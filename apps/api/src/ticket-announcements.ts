import type { TicketSale } from '@prisma/client'
import tourData from '../../../docs/iu-2027-world-tour.json'

type ConcertSource = {
  title: string
  sourceUrl: string | null
  tour: { title: string }
  venue: { city: string; country: string }
}

type TicketTime = Pick<TicketSale, 'url' | 'name' | 'platform' | 'startsAt'>

export function ticketAnnouncement(concert: ConcertSource, date: string | null, ticket: TicketTime) {
  if (!ticket.startsAt || !ticket.url) return undefined
  if (concert.sourceUrl === ticket.url) return concert.sourceUrl
  if (concert.tour.title !== tourData.tour.title) return undefined

  const venue = tourData.venues.find(item => item.city === concert.venue.city && item.country === concert.venue.country)
  const event = tourData.concerts.find(item =>
    item.venueKey === venue?.key && item.localDate === date && item.title === concert.title)
  if (!event) return undefined
  // 僅比對分享圖實際引用的欄位。編輯過的時間或平台須重新核對。
  return tourData.ticketSales.find(item =>
    item.venueKey === event.venueKey && item.name === ticket.name && item.platform === ticket.platform
    && item.url === ticket.url && Date.parse(item.startsAt) === ticket.startsAt?.getTime())?.sourceUrl
}
