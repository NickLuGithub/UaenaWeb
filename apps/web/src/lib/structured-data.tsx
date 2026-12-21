import type { ConcertItem, NewsItem } from '@uaena/shared'
import { artist } from '@uaena/shared'
import { absoluteUrl, concertDescription, siteName } from './seo'

export function JsonLd({ value }: { value: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{
    __html: JSON.stringify(value).replace(/</g, '\\u003c'),
  }} />
}

function venueInstant(instant: string, timeZone: string) {
  const fields = new Intl.DateTimeFormat('en-GB', {
    timeZone, timeZoneName: 'longOffset', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(instant))
  const { year, month, day, hour, minute, second, timeZoneName } =
    Object.fromEntries(fields.map(part => [part.type, part.value]))
  const offset = timeZoneName === 'GMT' ? '+00:00' : timeZoneName?.replace('GMT', '').replace('−', '-')
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`
}

export function concertEvent(item: ConcertItem, path: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: item.title,
    url: absoluteUrl(path),
    image: absoluteUrl(`${path}/og-image`),
    description: concertDescription(item),
    startDate: item.startsAt ? venueInstant(item.startsAt, item.venue.timeZone) : item.calendarDate ?? undefined,
    location: {
      '@type': 'Place', name: item.venue.name,
      address: { '@type': 'PostalAddress', addressLocality: item.venue.city, addressCountry: item.venue.country },
    },
    performer: { '@type': 'Person', name: artist.name, alternateName: artist.koreanName, sameAs: artist.officialYouTube },
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  }
}

export function newsArticle(item: NewsItem, path: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: item.title,
    description: item.summary,
    inLanguage: 'zh-TW',
    url: absoluteUrl(path),
    mainEntityOfPage: absoluteUrl(path),
    image: absoluteUrl(`${path}/og-image`),
    datePublished: item.publishedAt ?? undefined,
    dateModified: item.updatedAt,
    publisher: { '@type': 'Organization', name: siteName, url: absoluteUrl('/') },
    isBasedOn: item.sourceUrl,
  }
}
