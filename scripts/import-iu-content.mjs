import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const planOnly = process.argv.includes('--plan')
const datesOnly = process.argv.includes('--concert-dates')
const origin = new URL(process.env.PUBLIC_ORIGIN ?? 'http://localhost:8080')
const gateway = 'http://gateway:8080'
const resources = datesOnly ? ['tours', 'venues', 'concerts']
  : ['sources', 'news', 'tours', 'venues', 'concerts', 'tickets', 'albums', 'songs', 'videos', 'versions']
const load = (file) => JSON.parse(readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8'))
const tourData = load('iu-2027-world-tour.json')
const chantData = load('iu-fanchant-catalog.json')
const newsData = load('iu-2027-news.json')
const headers = { Origin: origin.origin, Host: origin.host }
const totals = Object.fromEntries(resources.map(resource => [resource, { added: 0, updated: 0, skipped: 0, review: 0, conflicts: 0, failed: 0 }]))
const expected = []
const issues = []
const pages = []
const held = []
const auditExpected = []
const runStartedAt = Date.now()
const keyText = value => value?.normalize('NFKC').trim().toLowerCase()
const sameText = (left, right) => keyText(left) === keyText(right)
const equivalent = (key, actual, wanted) => key.endsWith('At') && actual && wanted
  ? Date.parse(actual) === Date.parse(wanted)
  : actual === wanted
const changedFields = (row, payload) => Object.keys(payload).filter(key => !equivalent(key, row[key], payload[key]))

async function api(path, { method = 'GET', data, publicRequest = false } = {}) {
  const requestHeaders = publicRequest ? { Host: origin.host } : { ...headers }
  if (data) requestHeaders['Content-Type'] = 'application/json'
  const response = await fetch(`${gateway}/api/v1${path}`, {
    method, headers: requestHeaders, body: data ? JSON.stringify(data) : undefined,
    redirect: 'error', signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(`${method} ${path.split('?')[0]} HTTP ${response.status} ${result.error?.code ?? ''}`.trim())
  }
  return { data: response.status === 204 ? null : await response.json(), cookie: response.headers.get('set-cookie') }
}

async function list(resource) {
  const rows = []
  for (let page = 1; ; page += 1) {
    const { data } = await api(`/admin/${resource}?limit=50&page=${page}`)
    rows.push(...data.items)
    if (rows.length >= data.total || data.items.length === 0) return rows
  }
}

function putIssue(resource, name, type, reason) {
  totals[resource][type] += 1
  issues.push({ resource, name, type, reason })
}

async function reconcile(state, resource, name, match, makePayload, canUpdate = () => false) {
  try {
    const matches = state[resource].filter(match)
    if (matches.length > 1) {
      putIssue(resource, name, 'conflicts', '有多筆候選資料')
      return null
    }
    const existing = matches[0]
    const payload = makePayload(existing)
    const changed = existing ? changedFields(existing, payload) : []
    if (existing && changed.some(field => !canUpdate(field, existing, payload))) {
      putIssue(resource, name, 'conflicts', `保留現有欄位：${changed.join('、')}`)
      return existing
    }
    let row = existing
    let expectedPayload = payload
    if (!existing || changed.length) {
      const method = existing ? 'PUT' : 'POST'
      const path = `/admin/${resource}${existing ? `/${existing.id}` : ''}`
      if (planOnly) {
        row = { ...existing, ...payload, id: existing?.id ?? randomUUID() }
      } else {
        if (existing) {
          const { data: latest } = await api(path)
          if (latest.updatedAt !== existing.updatedAt) {
            putIssue(resource, name, 'conflicts', '比對後資料已被修改')
            return latest
          }
        }
        row = (await api(path, { method, data: payload })).data
        auditExpected.push({ resource, action: existing ? 'UPDATE' : 'CREATE', recordId: row.id })
      }
      if (resource === 'news' && row.publishedAt) expectedPayload = { ...payload, publishedAt: row.publishedAt }
      state[resource] = state[resource].filter(value => value.id !== row.id).concat(row)
      totals[resource][existing ? 'updated' : 'added'] += 1
    } else {
      totals[resource].skipped += 1
    }
    if (row.status === 'REVIEW') totals[resource].review += 1
    expected.push({ resource, name, row, payload: expectedPayload })
    return row
  } catch (error) {
    putIssue(resource, name, 'failed', error.message)
    return null
  }
}

const allowMissing = (field, existing) => existing[field] == null
const allowPublish = (field, existing, wanted) => field === 'status' && existing.status === 'DRAFT' && wanted.status === 'PUBLISHED'

async function backfillConcertDates(state) {
  for (const { venueKey, title, localDate, startsAt } of tourData.concerts) {
    if (startsAt || !localDate) continue
    const venue = tourData.venues.find(item => item.key === venueKey)
    const matches = state.concerts.filter(row => row.title === title
      && state.tours.some(tour => tour.id === row.tourId && tour.title === tourData.tour.title)
      && state.venues.some(saved => saved.id === row.venueId && saved.name === venue?.name && saved.country === venue.country))
    if (matches.length !== 1) {
      putIssue('concerts', title, 'conflicts', '場次資料無法唯一比對')
      continue
    }
    const [row] = matches
    if (row.startsAt) {
      totals.concerts.skipped += 1
      continue
    }
    await reconcile(state, 'concerts', title, saved => saved.id === row.id, () => ({
      title: row.title, tourId: row.tourId, venueId: row.venueId, startsAt: row.startsAt, localDate,
      sourceUrl: row.sourceUrl, rulesUrl: row.rulesUrl, realNameRequired: row.realNameRequired,
      status: row.status, isDemo: row.isDemo,
    }), (field, existing) => field === 'localDate' && allowMissing(field, existing))
  }
}

async function importContent(state) {
  const sync = (resource, name, match, makePayload, canUpdate) => reconcile(state, resource, name, match, makePayload, canUpdate)
  const sources = new Map()
  for (const source of newsData.sources) {
    const row = await sync('sources', source.name, row => row.url === source.url, () => source)
    sources.set(source.url, row?.id)
  }
  for (const { source, ...news } of newsData.news) {
    const sourceId = sources.get(source)
    if (!sourceId) {
      putIssue('news', news.slug, 'failed', '來源未能建立')
      continue
    }
    await sync('news', news.slug, row => row.slug === news.slug, existing => ({
      ...news, sourceId, category: 'CONCERT', isDemo: false,
      status: 'PUBLISHED', publishedAt: existing?.publishedAt ?? null,
    }), allowPublish)
  }

  const { scheduleSourceUrl, ...tour } = tourData.tour
  const tourRow = await sync('tours', tour.title, row => sameText(row.title, tour.title), () => tour, allowMissing)
  const venues = new Map()
  for (const { key, ...venue } of tourData.venues) {
    const row = await sync('venues', key, row => sameText(row.name, venue.name) && row.city === venue.city && row.country === venue.country, () => venue)
    venues.set(key, row?.id)
  }
  for (const { venueKey, localTime, localDate, ...concert } of tourData.concerts) {
    const venueId = venues.get(venueKey)
    if (!tourRow || !venueId) {
      putIssue('concerts', concert.title, 'failed', '巡演或場館未能建立')
      continue
    }
    const row = await sync('concerts', concert.title, row => row.tourId === tourRow.id && row.venueId === venueId && row.title === concert.title, existing => ({
      ...concert, tourId: tourRow.id, venueId, status: 'PUBLISHED',
      startsAt: concert.startsAt ?? existing?.startsAt ?? null,
      localDate: concert.startsAt || existing?.startsAt ? null : localDate,
      rulesUrl: existing?.rulesUrl ?? null, realNameRequired: existing?.realNameRequired ?? null,
    }), (field, existing, wanted) => allowMissing(field, existing) || allowPublish(field, existing, wanted)
      || (field === 'localDate' && Boolean(wanted.startsAt) && wanted.localDate === null))
    if (!row) continue
    if (!row.startsAt) held.push({ name: concert.title, localDate, localTime, missing: '開演時間', source: concert.sourceUrl ?? scheduleSourceUrl })
    for (const ticket of tourData.ticketSales.filter(ticket => ticket.venueKey === venueKey)) {
      const { name, platform, url, startsAt, endsAt, priceMin, priceMax, currency } = ticket
      await sync('tickets', `${concert.title} ${name}`, ticketRow => ticketRow.concertId === row.id && ticketRow.name === name, existing => {
        const priorStatus = existing?.status ?? 'ANNOUNCED'
        const ended = endsAt && Date.parse(endsAt) <= Date.now() && (!existing?.endsAt || equivalent('endsAt', existing.endsAt, endsAt))
        return {
          concertId: row.id, name, platform, url, startsAt,
          endsAt: endsAt ?? existing?.endsAt ?? null,
          priceMin: priceMin ?? existing?.priceMin ?? null, priceMax: priceMax ?? existing?.priceMax ?? null,
          currency: currency ?? existing?.currency ?? null,
          status: ended && ['ANNOUNCED', 'OPEN'].includes(priorStatus) ? 'CLOSED' : priorStatus,
        }
      }, (field, existing, wanted) => allowMissing(field, existing) || (field === 'status' && wanted.status === 'CLOSED'))
    }
  }

  const albums = new Map()
  for (const { album } of chantData.songs) {
    if (albums.has(album.title)) continue
    const row = await sync('albums', album.title, row => sameText(row.title, album.title), existing => ({ title: existing?.title ?? album.title }))
    albums.set(album.title, row?.id)
  }
  for (const { key, album, song, fanChant } of chantData.songs) {
    const albumId = albums.get(album.title)
    if (!albumId) {
      putIssue('songs', song.title, 'failed', '專輯未能建立')
      continue
    }
    const references = [fanChant, ...chantData.reverseFanChants.filter(entry => entry.songKey === key)].filter(entry => entry.video)
    const row = await sync('songs', song.title, row => sameText(row.title, song.title) || Boolean(song.koreanTitle && sameText(row.koreanTitle, song.koreanTitle)), existing => ({
      title: existing?.title ?? song.title, koreanTitle: song.koreanTitle ?? existing?.koreanTitle ?? null,
      albumId, featured: existing?.featured ?? false,
      status: references.length || existing?.status === 'PUBLISHED' ? 'PUBLISHED' : 'REVIEW',
    }), (field, existing, wanted) => allowMissing(field, existing) || allowPublish(field, existing, wanted) || (field === 'status' && existing.status === 'DRAFT' && wanted.status === 'REVIEW'))
    if (!row) continue
    if (fanChant.verification === 'FANCAFE_POST_PENDING') {
      held.push({ name: song.title, missing: '官方應援原帖', source: chantData.sources.officialFancafeBoard })
    }
    if (fanChant.officialLiveUrl) {
      references.push({ video: {
        youtubeId: new URL(fanChant.officialLiveUrl).searchParams.get('v'),
        title: 'IU 홀씨（Holssi）· THE WINNING 官方現場', official: true, publishedAt: null,
      } })
    }
    for (const { video, version, verification } of references) {
      const saved = await sync('videos', video.youtubeId, rowVideo => rowVideo.songId === row.id && rowVideo.youtubeId === video.youtubeId,
        existing => ({ ...video, songId: row.id, publishedAt: video.publishedAt ?? existing?.publishedAt ?? null }))
      if (!saved || !version || row.status !== 'PUBLISHED' || !saved.official) continue
      const name = verification === 'OFFICIAL_REVERSE_LIVE' ? `${version.name} · 僅影片` : 'IU 官方應援教學 · 僅影片'
      await sync('versions', `${song.title} ${name}`, rowVersion => rowVersion.songVideoId === saved.id && rowVersion.name === name,
        () => ({ name, songVideoId: saved.id, status: 'PUBLISHED', isDemo: false }), allowPublish)
    }
  }
}

async function verify() {
  const reread = Object.fromEntries(await Promise.all(resources.map(async resource => [resource, await list(resource)])))
  for (const { resource, name, row, payload } of expected) {
    const actual = reread[resource].find(item => item.id === row.id)
    if (!actual || changedFields(actual, payload).length) putIssue(resource, name, 'failed', '管理 API 回讀不一致')
    if (!actual || actual.status !== 'PUBLISHED') continue
    const publicPath = { news: `/news/${row.slug}`, concerts: `/concerts/${row.id}`, songs: `/songs/${row.id}` }[resource]
    if (!publicPath) continue
    try {
      const result = (await api(publicPath, { publicRequest: true })).data
      if (result.id !== row.id) throw new Error('公開資料識別不一致')
      if (resource === 'concerts') {
        if (result.venue.timeZone !== reread.venues.find(venue => venue.id === row.venueId)?.timeZone) throw new Error('場館時區不一致')
        if (payload.localDate && result.calendarDate !== payload.localDate) throw new Error('公開月曆日期不一致')
      }
      if (resource === 'songs') {
        const versions = reread.versions.filter(version => version.status === 'PUBLISHED' && reread.videos.some(video => video.songId === row.id && video.id === version.songVideoId))
        if (versions.length) {
          const current = (await api(`${publicPath}/chants`, { publicRequest: true })).data.items
          if (versions.some(version => !current.some(value => value.id === version.id))) throw new Error('官方影片版本未出現在公開應援 API')
        }
      }
      pages.push({ resource, title: row.title, path: resource === 'songs' ? `/fan-chant/${row.id}` : publicPath })
    } catch (error) {
      putIssue(resource, name, 'failed', error.message)
    }
  }
  if (auditExpected.length) {
    const audit = await list('audit')
    const verified = auditExpected.filter(wanted => audit.some(row => Date.parse(row.createdAt) >= runStartedAt
      && row.resource === wanted.resource && row.action === wanted.action && row.recordId === wanted.recordId))
    if (verified.length !== auditExpected.length) throw new Error('操作紀錄回讀不完整')
    return verified.length
  }
  return 0
}

async function main() {
  if (origin.origin !== 'http://localhost:8080' || !process.env.ADMIN_PASSWORD) throw new Error('本機 Origin 或管理員設定未就緒')
  const { data, cookie } = await api('/auth/login', { method: 'POST', data: {
    email: process.env.ADMIN_EMAIL ?? 'admin@uaena.local', password: process.env.ADMIN_PASSWORD,
  } })
  if (data.user?.role !== 'ADMIN' || !cookie || !data.csrfToken) throw new Error('管理員工作階段未就緒')
  headers.Cookie = cookie.split(';', 1)[0]
  headers['x-csrf-token'] = data.csrfToken
  try {
    const state = Object.fromEntries(await Promise.all(resources.map(async resource => [resource, await list(resource)])))
    if (datesOnly) await backfillConcertDates(state)
    else await importContent(state)
    const audited = planOnly ? 0 : await verify()
    console.log(JSON.stringify({ mode: planOnly ? 'plan' : 'apply', totals, audited, issues, held, pages }, null, 2))
    if (issues.some(issue => issue.type === 'failed')) process.exitCode = 1
  } finally {
    await api('/auth/logout', { method: 'POST' })
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
