import { expect, test, type Locator } from '@playwright/test'
import type { ConcertItem, NewsItem, Page, Song } from '../packages/shared/src'

async function usesNoto(locator: Locator) {
  await expect(locator).toBeVisible()
  await locator.page().evaluate(() => document.fonts.ready)
  await expect(locator).toHaveCSS('font-family', /Noto Sans Variable.*Noto Sans TC Variable/)
}

test('字型來源、語系字形、深色模式與全站表單', async ({ page, request }, testInfo) => {
  test.setTimeout(120_000)
  const fontFailures: string[] = []
  const fontResponses = new Set<string>()
  const origin = new URL(testInfo.project.use.baseURL!).origin
  page.on('requestfailed', request => {
    if (request.resourceType() === 'font' && request.frame() === page.mainFrame() && !/abort|cancel/i.test(request.failure()?.errorText ?? '')) {
      fontFailures.push(new URL(request.url()).pathname)
    }
  })
  page.on('response', response => {
    if (response.request().resourceType() !== 'font' || response.request().frame() !== page.mainFrame()) return
    const url = new URL(response.url())
    const headers = response.headers()
    if (url.origin !== origin || !url.pathname.startsWith('/fonts/') ||
        response.status() >= 400 || !headers['content-type']?.startsWith('font/woff2') ||
        !headers['cache-control']?.includes('immutable')) fontFailures.push(url.pathname)
    fontResponses.add(url.pathname)
  })
  page.on('console', message => {
    if (message.location().url.startsWith(origin) && /font-src|failed to decode downloaded font|OTS parsing error/i.test(message.text())) fontFailures.push(message.text())
  })
  await page.addInitScript(() => {
    const shifts: { value: number; startTime: number }[] = []
    if (PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) {
      new PerformanceObserver(list => {
        for (const event of list.getEntries()) {
          const entry = event as PerformanceEntry & { hadRecentInput: boolean; value: number }
          if (!entry.hadRecentInput) shifts.push({ value: entry.value, startTime: entry.startTime })
        }
      }).observe({ type: 'layout-shift', buffered: true })
      Object.assign(window, { shifts })
    }
  })

  await page.setViewportSize({ width: 1280, height: 800 })
  const home = await page.goto('/')
  expect(home?.headers()['content-security-policy']).toMatch(/font-src 'self'/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW')
  await usesNoto(page.locator('.hero h1'))
  await usesNoto(page.locator('.brand').first())
  await usesNoto(page.locator('.hero .button').first())
  await usesNoto(page.locator('.desktop-nav a').first())
  await expect(page.locator('.countdown strong').first()).toHaveCSS('font-variant-numeric', 'tabular-nums')
  await expect(page.locator('link[rel=preload][as=font]')).toHaveCount(1)
  const initialFonts = await page.evaluate(async () => {
    await document.fonts.ready
    const resources = performance.getEntriesByType('resource').filter(resource => resource.name.endsWith('.woff2')) as PerformanceResourceTiming[]
    return {
      count: resources.length,
      bytes: resources.reduce((sum, font) => sum + font.encodedBodySize, 0),
      regionalFonts: resources.filter(resource => /noto-sans-(jp|kr)-/.test(resource.name)).map(resource => new URL(resource.name).pathname),
      shifts: (window as Window & { shifts?: { value: number }[] }).shifts?.reduce((sum, entry) => sum + entry.value, 0),
    }
  })
  expect(initialFonts.count).toBeGreaterThan(0)
  expect(initialFonts.regionalFonts.every(path => !path.includes('/noto-sans-jp-'))).toBe(true)
  console.log(`${testInfo.project.name} 首頁字型`, JSON.stringify(initialFonts))
  const before = await page.locator('.countdown').evaluate(node => node.getBoundingClientRect().width)
  const second = await page.locator('.countdown strong').last().textContent()
  await expect(page.locator('.countdown strong').last()).not.toHaveText(second!)
  expect(await page.locator('.countdown').evaluate(node => node.getBoundingClientRect().width)).toBe(before)

  const profiles = [
    ['zh-TW', 'Noto Sans TC Variable', '繁體字骨語臺灣'],
    ['ja', 'Noto Sans JP Variable', '日本語の東京骨'],
    ['ko', 'Noto Sans KR Variable', '한국어 가나다骨'],
    ['en', 'Noto Sans Variable', 'Music 0123456789 ₩ ¥'],
  ] as const
  const typography = await page.evaluate(async profiles => {
    const portal = document.createElement('aside')
    portal.setAttribute('role', 'tooltip')
    document.body.appendChild(portal)
    try {
      return await Promise.all(profiles.map(async ([language, family, text]) => {
        const sample = document.createElement('span')
        sample.lang = language
        sample.textContent = text
        portal.appendChild(sample)
        const faces = await document.fonts.load(`400 18px "${family}"`, text)
        return {
          family: getComputedStyle(sample).fontFamily,
          loaded: faces.length > 0 && faces.every(face => face.status === 'loaded'),
        }
      }))
    } finally {
      portal.remove()
    }
  }, profiles)
  for (const [index, [, family]] of profiles.entries()) {
    expect(typography[index]?.family).toContain(family)
    expect(typography[index]?.loaded, family).toBe(true)
  }
  await page.getByRole('button', { name: '切換深色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await usesNoto(page.locator('.hero h1'))
  await page.getByRole('button', { name: '切換淺色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  const [news, concerts, songs] = await Promise.all([
    request.get('/api/v1/news').then(response => response.json()) as Promise<Page<NewsItem>>,
    request.get('/api/v1/concerts').then(response => response.json()) as Promise<Page<ConcertItem>>,
    request.get('/api/v1/songs').then(response => response.json()) as Promise<Page<Song>>,
  ])
  const article = news.items[0]!
  const concert = concerts.items.find(item => item.calendarDate && item.ticketSales.length)!
  const song = songs.items.find(item => item.title === 'Love wins all')!

  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/news')
  await usesNoto(page.getByRole('searchbox'))
  await usesNoto(page.locator('.filter-select select'))
  await page.goto(`/news/${article.slug}`)
  await usesNoto(page.locator('.article-body'))
  await page.goto('/concerts?view=list')
  await usesNoto(page.locator('.concert-card h3').first())
  await page.locator('.concert-country-trigger').click()
  await usesNoto(page.locator('.concert-country-options button').first())
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/concerts?month=${concert.calendarDate?.slice(0, 7)}`)
  await usesNoto(page.locator('#calendar-heading'))
  await usesNoto(page.getByLabel('年份'))
  await page.getByRole('button', { name: `場次資訊 · ${concert.title}` }).click()
  await usesNoto(page.getByRole('dialog').locator('h2'))
  await page.getByRole('button', { name: '關閉場次資訊' }).click()
  await page.goto(`/concerts/${concert.id}`)
  await usesNoto(page.locator('.concert-detail h1'))
  await usesNoto(page.locator('.ticket-list .tabular-nums').first())
  await page.goto(`/fan-chant/${song.id}`)
  await expect(page.locator('.cue-row [lang=ko]').first()).toHaveCSS('font-family', /Noto Sans KR Variable/)
  await usesNoto(page.locator('.practice-filter select'))

  await page.setViewportSize({ width: 320, height: 780 })
  for (const path of ['/', '/news', `/news/${article.slug}`, '/concerts?view=list', '/concerts', `/concerts/${concert.id}`, `/fan-chant/${song.id}`, '/admin']) {
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true)
    if (path === '/') {
      const fits = await page.locator('.hero h1').evaluate(node => node.scrollWidth <= node.clientWidth + 1)
      expect(fits, '手機首頁品牌文字').toBe(true)
    }
  }
  const email = page.getByLabel('電子郵件')
  await usesNoto(email)
  expect(await email.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(16)
  expect(await page.locator('meta[name=viewport]').getAttribute('content')).not.toMatch(/user-scalable\s*=\s*no|maximum-scale/)
  await page.getByLabel('電子郵件').fill(process.env.ADMIN_EMAIL!)
  await page.getByLabel('密碼').fill(process.env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: '登入' }).click()
  await page.getByRole('button', { name: /新增/ }).first().click()
  const editor = page.locator('.admin-editor')
  await usesNoto(editor.locator('h2'))
  await usesNoto(editor.locator('select').first())
  await usesNoto(editor.locator('textarea').first())
  for (const field of await editor.locator('select, textarea, input:not([type=checkbox])').all()) {
    expect(await field.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(16)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: '登出' }).click()
  await expect(email).toBeVisible()
  expect(fontResponses.size).toBeGreaterThan(0)
  expect(fontFailures).toEqual([])
})
