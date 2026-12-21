import { expect, test, type APIResponse } from '@playwright/test'
import type { ConcertItem, NewsItem, Page, SessionInfo, Song } from '../packages/shared/src'

const crawler = { headers: { 'user-agent': 'facebookexternalhit/1.1' } }

async function rawHead(response: APIResponse) {
  expect(response.status()).toBe(200)
  const html = await response.text()
  const head = html.match(/<head>[\s\S]+?<\/head>/)?.[0]
  expect(head).toBeTruthy()
  return { html, head: head ?? '' }
}

async function png(response: APIResponse) {
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('image/png')
  const pixels = await response.body()
  expect(pixels.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([pixels.readUInt32BE(16), pixels.readUInt32BE(20)]).toEqual([1200, 630])
  return pixels
}

test('公開正文與 Metadata 可從原始 HTML 讀取，兩個場次各有分享圖', async ({ page, request }) => {
  const { items: news } = await (await request.get('/api/v1/news')).json() as Page<NewsItem>
  const { items: concerts } = await (await request.get('/api/v1/concerts')).json() as Page<ConcertItem>
  const { items: songs } = await (await request.get('/api/v1/songs')).json() as Page<Song>
  const first = news.find(item => item.slug === 'tour-guide-demo')!
  const song = songs.find(item => item.title === 'Love wins all')!
  const article = await rawHead(await request.get(`/news/${first.slug}`, crawler))
  expect(article.head).toContain(first.title)
  expect(article.head).toContain('name="twitter:card" content="summary_large_image"')
  expect(article.head).toContain(`/news/${first.slug}/og-image`)
  expect(article.html).toContain(first.body)
  expect(article.head).toContain('name="robots" content="noindex')

  const practice = await rawHead(await request.get(`/fan-chant/${song.id}`))
  expect(practice.head).toContain(song.title)
  expect(practice.html).toContain('하나, 둘!')
  expect(practice.html).toContain('應援時間軸')

  const [left, right] = concerts
  expect(left && right).toBeTruthy()
  const paths = [`/concerts/${left!.id}`, `/concerts/${right!.id}`]
  const [leftPage, rightPage, leftPng, rightPng] = await Promise.all([
    request.get(paths[0]!, crawler).then(rawHead),
    request.get(paths[1]!, crawler).then(rawHead),
    request.get(`${paths[0]}/og-image`).then(png),
    request.get(`${paths[1]}/og-image`).then(png),
  ])
  expect(leftPage.head).toContain(`${paths[0]}/og-image`)
  expect(rightPage.head).toContain(`${paths[1]}/og-image`)
  expect(leftPage.html).toContain('售票階段')
  expect(leftPng.equals(rightPng)).toBe(false)

  const taiwan = concerts.find(item => item.venue.country === 'TW')
  expect(taiwan).toBeTruthy()
  await page.goto('/news')
  const flagDrawn = await page.evaluate(async id => {
    const picture = new Image()
    picture.src = `/concerts/${id}/og-image`
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = picture.naturalWidth
    canvas.height = picture.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(picture, 0, 0)
    const flag = context.getImageData(76, 62, 56, 42).data
    for (let i = 0; i < flag.length; i += 4) {
      if (flag[i]! > 180 && flag[i + 1]! < 65 && flag[i + 2]! < 85) return true
    }
    return false
  }, taiwan!.id)
  expect(flagDrawn).toBe(true)

  const absent = '11111111-1111-4111-8111-111111111111'
  for (const path of ['/news/seo-missing', '/concerts/invalid-id', `/concerts/${absent}`, `/fan-chant/${absent}`,
    '/news/seo-missing/og-image', `/concerts/${absent}/og-image`, '/seo-route-missing']) {
    expect((await request.get(path)).status(), path).toBe(404)
  }

  const admin = await request.get('/admin')
  expect(admin.headers()['x-robots-tag']).toContain('noindex')
  expect((await rawHead(admin)).head).toContain('noindex')
  expect((await request.get('/api/v1/admin/news')).status()).toBe(401)
  if (!process.env.SEO_EXPECT_ORIGIN) {
    expect((await request.get('/')).headers()['x-robots-tag']).toContain('noindex')
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('<loc>')
    expect(await (await request.get('/robots.txt')).text()).not.toContain('Sitemap:')
  }
})

test('正式索引模式隨發布、修改及下架更新 sitemap 與分享圖', async ({ request, baseURL }) => {
  const expectedOrigin = process.env.SEO_EXPECT_ORIGIN
  test.skip(!expectedOrigin, '僅在隔離的正式索引驗證容器執行')
  const origin = new URL(baseURL!).origin
  const login = await request.post('/api/v1/auth/login', {
    headers: { origin },
    data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  })
  expect(login.status()).toBe(200)
  const headers = { origin, 'x-csrf-token': ((await login.json()) as SessionInfo).csrfToken }
  const admin = '/api/v1/admin'
  const slug = `seo-demo-${Date.now()}`
  const path = `/news/${slug}`
  const fullPath = `${expectedOrigin}${path}`
  const xml = async () => {
    const response = await request.get('/sitemap.xml')
    expect(response.headers()['content-type']).toContain('xml')
    const output = await response.text()
    expect(output).not.toContain('localhost')
    return output
  }
  const latest = (xml: string) => xml.match(new RegExp(`<loc>${fullPath}</loc>\\s*<lastmod>([^<]+)</lastmod>`))?.[1]
  let id: string | undefined
  try {
    const sources = await (await request.get(`${admin}/sources`)).json() as Page<{ id: string }>
    const draft = {
      sourceId: sources.items[0]!.id, slug, title: 'DEMO · 搜尋索引驗收',
      summary: '僅供隔離容器驗收。', body: '測試發布後的伺服器 HTML。',
      sourceUrl: 'https://www.youtube.com/@dlwlrma', originalLanguage: 'zh-TW', category: 'OTHER',
      status: 'DRAFT', isDemo: false,
    }
    const created = await request.post(`${admin}/news`, { headers, data: draft })
    expect(created.status()).toBe(201)
    id = ((await created.json()) as NewsItem).id
    expect(await xml()).not.toContain(fullPath)
    expect((await request.get(path, crawler)).status()).toBe(404)
    const save = (data: object) => request.put(`${admin}/news/${id}`, { headers, data: { ...draft, ...data } })
    expect((await save({ status: 'PUBLISHED' })).status()).toBe(200)
    const published = await rawHead(await request.get(path, crawler))
    expect(published.head).toContain(`rel="canonical" href="${fullPath}"`)
    expect(published.head).toContain(`${fullPath}/og-image`)
    expect(published.html).toContain('"@type":"Article"')
    expect(published.html).toContain(draft.body)
    expect(published.head).not.toContain('noindex')
    const before = latest(await xml())
    expect(before).toBeTruthy()
    const beforeImage = await request.get(`${path}/og-image`).then(png)
    expect((await save({ status: 'PUBLISHED', title: 'DEMO · 修改後的分享標題' })).status()).toBe(200)
    const after = latest(await xml())
    expect(Date.parse(after!)).toBeGreaterThan(Date.parse(before!))
    expect((await request.get(`${path}/og-image`).then(png)).equals(beforeImage)).toBe(false)
    expect((await rawHead(await request.get(path))).head).toContain('修改後的分享標題')
    expect((await save({ status: 'PUBLISHED', isDemo: true })).status()).toBe(200)
    expect(await xml()).not.toContain(fullPath)
    expect((await rawHead(await request.get(path))).head).toContain('noindex')
    expect((await save({ status: 'DRAFT' })).status()).toBe(200)
    expect(await xml()).not.toContain(fullPath)
    expect((await request.get(path)).status()).toBe(404)
    expect((await request.get(`${path}/og-image`)).status()).toBe(404)
    expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${expectedOrigin}/sitemap.xml`)
  } finally {
    if (id) expect((await request.delete(`${admin}/news/${id}`, { headers })).status()).toBe(204)
    await request.post('/api/v1/auth/logout', { headers })
  }
})
