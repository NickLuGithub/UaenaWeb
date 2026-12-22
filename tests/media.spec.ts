import { expect, test } from '@playwright/test'
import type { AdminMedia, HomeData, NewsItem, Page, SessionInfo } from '../packages/shared/src'

test('媒體審核、照片裁切、新聞退路及停用透過公開 API 生效', async ({ page, request, baseURL }) => {
  test.skip(process.env.MEDIA_E2E !== '1', '此驗收會在隔離專案留下停用的無人物測試圖')
  const base = '/api/v1'
  const admin = `${base}/admin`
  const origin = new URL(baseURL!).origin
  const name = `DEMO-media-${Date.now()}.png`
  const alt = 'DEMO · 紫色方塊'
  let assetId: string | undefined
  let newsId: string | undefined
  const slug = `demo-media-${Date.now()}`
  const login = await page.request.post(`${base}/auth/login`, {
    headers: { origin }, data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  })
  expect(login.status()).toBe(200)
  const headers = { origin, 'x-csrf-token': ((await login.json()) as SessionInfo).csrfToken }
  const review = {
    category: 'PHOTO', sourceType: 'LICENSED_DESIGN', reviewStatus: 'APPROVED', isAiGenerated: false,
    altText: alt, sourceUrl: null, photographer: 'DEMO 攝影欄位', rightsHolder: 'UAENA HUB 測試',
    licenseType: '測試自製圖形', licenseEvidence: '本測試程式以 Canvas 繪製', licenseScope: '隔離測試環境',
    licenseUrl: null, attribution: 'UAENA HUB DEMO', attested: true,
  }

  try {
    expect((await request.get(`${admin}/media`)).status()).toBe(401)
    expect((await page.request.post(`${admin}/media?name=test.png`, {
      headers: { origin, 'content-type': 'application/octet-stream' }, data: Buffer.from('DEMO'),
    })).status()).toBe(403)
    expect((await page.request.post(`${admin}/media?name=test.svg`, {
      headers: { ...headers, 'content-type': 'application/octet-stream' }, data: Buffer.from('<svg/>'),
    })).status()).toBe(415)

    await page.goto('/admin/media')
    await expect(page.getByRole('heading', { name: '媒體素材' })).toBeVisible()
    const image64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 1200
      canvas.height = 600
      const context = canvas.getContext('2d')!
      context.fillStyle = '#362345'
      context.fillRect(0, 0, 1200, 600)
      context.fillStyle = '#f1dcee'
      context.fillRect(600, 0, 600, 600)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    await page.getByLabel('圖片檔案').setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(image64, 'base64') })
    const uploadResponse = page.waitForResponse(response => response.url().includes('/admin/media?name=') && response.request().method() === 'POST')
    await page.getByRole('button', { name: '上傳圖片' }).click()
    const uploaded = await uploadResponse
    expect(uploaded.status()).toBe(201)
    const asset = await uploaded.json() as AdminMedia
    assetId = asset.id
    expect(asset.reviewStatus).toBe('PENDING')
    const assetPath = `${admin}/media/${assetId}`
    const publicImage = `${base}/media/${assetId}/image`
    expect((await request.get(publicImage)).status()).toBe(404)
    expect((await request.get(`${assetPath}/image`)).status()).toBe(401)
    await expect(page.getByRole('img', { name })).toBeVisible()

    const save = (data: object) => page.request.put(assetPath, { headers, data: { ...review, ...data } })
    expect((await save({ attested: false })).status()).toBe(422)
    expect((await save({ isAiGenerated: true })).status()).toBe(422)
    expect((await save({ sourceType: 'UNKNOWN' })).status()).toBe(422)
    expect((await save({ licenseEvidence: null })).status()).toBe(422)
    expect((await page.request.put(assetPath, { headers: { ...headers, origin: 'https://example.org' }, data: review })).status()).toBe(403)
    await page.getByLabel('替代文字').fill(alt)
    await page.getByLabel('來源類型').selectOption(review.sourceType)
    await page.getByLabel('攝影者').fill(review.photographer)
    await page.getByLabel('權利人／授權者').fill(review.rightsHolder)
    await page.getByLabel('授權類型').fill(review.licenseType)
    await page.getByLabel('公開署名').fill(review.attribution)
    await page.getByLabel('授權證明', { exact: true }).fill(review.licenseEvidence)
    await page.getByLabel('授權使用範圍').fill(review.licenseScope)
    await page.getByLabel('審核狀態').selectOption('APPROVED')
    await page.getByLabel(/我已人工核對/).check()
    await page.getByRole('button', { name: '儲存審核' }).click()
    await expect(page.getByRole('button', { name: '選為首頁主視覺' })).toBeVisible()
    expect((await request.get(publicImage)).status()).toBe(404)

    await page.getByLabel(/桌面水平/).press('End')
    await page.getByLabel(/手機垂直/).press('Home')
    await page.getByRole('button', { name: '選為首頁主視覺' }).click()
    await expect(page.getByRole('button', { name: '取消主視覺' })).toBeVisible()
    const home = await (await request.get(`${base}/home`)).json() as HomeData
    expect(home.hero).toMatchObject({ media: { id: assetId, altText: alt }, desktopX: 100, mobileY: 0 })
    expect(home.hero?.media).not.toHaveProperty('licenseEvidence')
    const image = await request.get(`${publicImage}?w=480`)
    expect(image.status()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/webp')
    expect(image.headers()['cache-control']).toBe('no-store')
    await page.goto('/')
    const photo = page.getByRole('img', { name: alt })
    await expect(photo).toHaveCSS('object-position', '100% 50%')
    await expect(page.locator('.hero figcaption')).toContainText(review.photographer)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(photo).toHaveCSS('object-position', '50% 0%')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    const sources = await (await page.request.get(`${admin}/sources`)).json() as Page<{ id: string }>
    const record = {
      title: 'DEMO · 媒體驗收新聞', slug, sourceId: sources.items[0]!.id, sourceUrl: 'https://www.youtube.com/@dlwlrma',
      category: 'OTHER', originalLanguage: 'zh-TW', summary: '新聞摘要', body: '新聞內文', status: 'PUBLISHED', isDemo: true,
    }
    const created = await page.request.post(`${admin}/news`, { headers, data: record })
    expect(created.status()).toBe(201)
    newsId = ((await created.json()) as NewsItem).id
    expect((await page.request.put(`${assetPath}/usage/news/${newsId}`, { headers })).status()).toBe(204)
    await page.goto(`/news?q=${encodeURIComponent(record.title)}`)
    await expect(page.locator('.news-thumbnail img')).toHaveAttribute('alt', alt)
    await page.route(`**${publicImage}*`, route => route.fulfill({ status: 404 }))
    await page.reload()
    await expect(page.locator('.news-icon')).toBeVisible()
    await expect(page.locator('.news-thumbnail')).toHaveCount(0)
    await page.unrouteAll()
    expect((await request.get(`/news/${slug}/og-image`)).headers()['content-type']).toContain('image/png')
    expect((await save({ reviewStatus: 'DISABLED', attested: false })).status()).toBe(200)
    expect((await request.get(publicImage)).status()).toBe(404)
    expect(((await (await request.get(`${base}/home`)).json()) as HomeData).hero).toBeNull()
    expect(((await (await request.get(`${base}/news/${slug}`)).json()) as NewsItem).media).toBeNull()
    expect((await page.request.get(`${assetPath}/image`)).status()).toBe(200)
    const { items } = await (await page.request.get(`${admin}/audit?limit=50`)).json() as Page<{ recordId: string; action: string }>
    expect(items.filter(item => item.recordId === assetId).map(item => item.action)).toEqual(
      expect.arrayContaining(['UPLOAD', 'APPROVED', 'SET_HERO', 'ATTACH', 'DISABLED']),
    )
  } finally {
    if (assetId) {
      const path = `${admin}/media/${assetId}`
      await page.request.delete(`${path}/hero`, { headers })
      await page.request.put(path, { headers, data: { ...review, reviewStatus: 'DISABLED', attested: false } })
    }
    if (newsId) await page.request.delete(`${admin}/news/${newsId}`, { headers })
    await page.request.post(`${base}/auth/logout`, { headers })
  }
})

test('照片紀錄與原尺寸圖片跨 API 容器重建保存', async ({ request, baseURL }) => {
  test.skip(process.env.MEDIA_PERSISTENCE !== '1', '僅在含媒體驗收資料且已重建 API 的隔離容器執行')
  const origin = new URL(baseURL!).origin
  const login = await request.post('/api/v1/auth/login', {
    headers: { origin }, data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  })
  expect(login.status()).toBe(200)
  const headers = { origin, 'x-csrf-token': ((await login.json()) as SessionInfo).csrfToken }
  const list = await (await request.get('/api/v1/admin/media')).json() as Page<AdminMedia>
  const asset = list.items.find(item => /^DEMO-media-\d+\.png$/.test(item.fileName) && item.reviewStatus === 'DISABLED')
  expect(asset?.altText).toBe('DEMO · 紫色方塊')
  expect(asset?.width).toBe(1200)
  const stored = await request.get(`/api/v1/admin/media/${asset?.id}/image`)
  expect(stored.headers()['content-type']).toBe('image/webp')
  expect((await stored.body()).subarray(8, 12).toString()).toBe('WEBP')
  expect((await request.get(`/api/v1/media/${asset?.id}/image`)).status()).toBe(404)
  await request.post('/api/v1/auth/logout', { headers })
})
