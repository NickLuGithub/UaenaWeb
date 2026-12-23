type Match = {
  eventName?: string
  artistName?: string
  eventDate?: string | null
  venueName?: string | null
  city?: string | null
  countryCode?: string | null
  ticketPlatform?: string | null
}
const clean = (s?: string | null) =>
  s
    ?.normalize('NFKC')
    .toLowerCase()
    .replace(/臺/g, '台')
    .replace(/[^\p{L}\d]/gu, '') || ''
export function rankConcert(a: Match, b: Match & { platforms: (string | null)[]; isDemo: boolean }) {
  const same = (k: keyof Match) => !!clean(a[k]) && clean(a[k]) === clean(b[k])
  if (
    ['eventDate', 'city', 'countryCode', 'artistName'].some((k) => a[k as keyof Match] && !same(k as keyof Match))
  )
    return 0
  if (!b.isDemo && same('eventDate') && same('eventName') && same('venueName')) return 100
  return (
    (same('eventDate') ? 25 : 0) +
    (same('eventName') ? 25 : 0) +
    (same('artistName') ? 10 : 0) +
    (same('venueName') ? 15 : 0) +
    (same('city') ? 10 : 0) +
    (same('countryCode') ? 5 : 0) +
    (a.ticketPlatform && b.platforms.some((p) => clean(p) === clean(a.ticketPlatform)) ? 5 : 0)
  )
}
