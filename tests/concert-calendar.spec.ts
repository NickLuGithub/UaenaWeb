import { expect, test } from '@playwright/test'
import type { ConcertItem, Page } from '../packages/shared/src/index'

test.use({ timezoneId: 'America/Los_Angeles' })

test('月曆共用篩選、同日多場、未公布日期及場館日期跨月', async ({ page, request, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://localhost:8080').origin
  const login = await request.post('/api/v1/auth/login', {
    headers: { origin }, data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  })
  expect(login.ok()).toBe(true)
  const headers = { origin, 'x-csrf-token': (await login.json()).csrfToken as string }
  const fixture = `月曆驗收 ${Date.now()}`
  const deletions: string[] = []
  const hydrationErrors: string[] = []
  page.on('pageerror', error => {
    if (/hydration failed|minified React error #418/i.test(error.message)) hydrationErrors.push(error.message)
  })
  async function create(resource: string, data: object) {
    const response = await request.post(`/api/v1/admin/${resource}`, { headers, data })
    expect(response.ok()).toBe(true)
    const item = await response.json()
    deletions.unshift(`/api/v1/admin/${resource}/${item.id}`)
    return item.id as string
  }

  try {
    const tourId = await create('tours', { title: fixture, isDemo: true })
    const tokyo = await create('venues', { name: fixture, city: '東京長城市名稱', country: 'JP', timeZone: 'Asia/Tokyo' })
    const taipei = await create('venues', { name: fixture, city: '臺北', country: 'TW', timeZone: 'Asia/Taipei' })
    const hongKong = await create('venues', { name: fixture, city: '香港', country: 'HK', timeZone: 'Asia/Hong_Kong' })
    const unknown = await create('venues', { name: fixture, city: '地點待公布', country: 'ZZ', timeZone: 'UTC' })
    const common = { tourId, status: 'PUBLISHED', isDemo: true }
    const firstTitle = `${fixture} 跨月`
    const first = await create('concerts', {
      ...common, venueId: tokyo, title: firstTitle, startsAt: '2091-02-28T16:45:00Z',
    })
    await create('concerts', { ...common, venueId: tokyo, title: `${fixture} 第二場`, localDate: '2091-03-01' })
    const third = await create('concerts', { ...common, venueId: taipei, title: `${fixture} 第三場`, localDate: '2091-03-01' })
    await create('concerts', { ...common, venueId: unknown, title: `${fixture} 未公布` })
    await create('concerts', { ...common, venueId: hongKong, title: `${fixture} 香港場`, localDate: '2091-04-07' })
    await create('tickets', { concertId: third, name: '一般售票', status: 'OPEN' })

    const month = await request.get(`/api/v1/concerts?tourId=${tourId}&month=2091-03`)
    expect(month.ok()).toBe(true)
    const results: Page<ConcertItem> = await month.json()
    expect(results.items).toHaveLength(3)
    expect(results.items.find(item => item.id === first)?.calendarDate).toBe('2091-03-01')
    const february = await request.get(`/api/v1/concerts?tourId=${tourId}&month=2091-02`)
    expect((await february.json()).total).toBe(0)
    const undated = await request.get(`/api/v1/concerts?tourId=${tourId}&schedule=undated`)
    expect((await undated.json()).total).toBe(1)

    await page.goto(`/concerts?tourId=${tourId}`)
    const heading = page.locator('#calendar-heading')
    const today = await page.evaluate(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() + 1 }))
    await expect(heading).toHaveText(`${today.year} 年 ${today.month} 月`)
    await expect(page.locator('[aria-current=date]')).toBeVisible()
    await page.getByLabel('年份').fill('2091')
    await page.getByLabel('月份', { exact: true }).selectOption('03')
    await page.getByRole('button', { name: '跳轉', exact: true }).click()
    await expect(heading).toHaveText('2091 年 3 月')
    await page.getByRole('searchbox').fill(fixture)
    const day = page.locator('[data-date="2091-03-01"]')
    const flag = day.getByRole('img', { name: '日本' }).first()
    await expect(flag).toBeVisible()
    await expect.poll(() => flag.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await expect(day.getByRole('link', { name: firstTitle, exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: '日期待公布' }).getByRole('img', { name: '國家或地區未提供' })).toBeVisible()
    await day.getByRole('button', { name: /全部 3 場/ }).click()
    const selected = page.locator('#concert-day-agenda')
    await expect(selected.getByRole('link')).toHaveCount(3)
    await expect(selected.getByText('01:45')).toBeVisible()
    await expect(selected.getByText('時間待公布')).toHaveCount(2)

    await day.getByRole('button', { name: `場次資訊 · ${firstTitle}` }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('活動所在地 · Asia/Tokyo')).toBeVisible()
    await expect(dialog.getByText('你的本地時間')).toBeVisible()
    await dialog.getByRole('button', { name: '關閉場次資訊' }).click()
    const direct = day.getByRole('link', { name: firstTitle, exact: true })
    await expect(direct).toHaveAttribute('href', `/concerts/${first}`)
    await direct.click()
    await expect(page).toHaveURL(new RegExp(`/concerts/${first}$`))
    await page.goBack()

    await page.getByLabel('國家或地區 · 全部國家').click()
    await expect(page.getByRole('group', { name: '國家或地區', exact: true }).getByRole('button', { name: '香港' })).toBeVisible()
    await page.getByRole('group', { name: '國家或地區', exact: true }).getByRole('button', { name: /台灣|臺灣/ }).click()
    await expect(page.locator('#concert-month-agenda')).toBeVisible()
    await expect(day.getByRole('link')).toHaveCount(1)
    await page.getByLabel('城市').selectOption('臺北')
    await page.getByLabel('售票狀態', { exact: true }).selectOption('OPEN')
    const listButton = page.getByRole('button', { name: '列表檢視' })
    await listButton.click()
    await expect(listButton).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.card-grid').getByRole('heading', { name: `${fixture} 第三場` })).toBeVisible()
    await expect(page.locator('.card-grid').getByRole('heading', { name: firstTitle })).toHaveCount(0)
    await page.getByRole('button', { name: '月曆檢視' }).click()
    await page.getByRole('button', { name: '下一個月' }).click()
    await expect(heading).toHaveText('2091 年 4 月')
    await expect(page.getByRole('searchbox')).toHaveValue(fixture)
    await expect(page.getByLabel('城市')).toHaveValue('臺北')
    await expect(page.getByLabel('巡演')).toHaveValue(tourId)
    await expect(page.getByLabel('售票狀態', { exact: true })).toHaveValue('OPEN')
    await page.getByRole('button', { name: '上一個月' }).click()
    await expect(heading).toHaveText('2091 年 3 月')
    await expect(day.getByRole('link')).toHaveCount(1)

    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await page.getByRole('button', { name: '切換深色模式' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await day.locator('.calendar-day-button').click()
    await expect(selected.getByRole('heading', { name: `${fixture} 第三場` })).toBeVisible()
    await page.getByRole('button', { name: '返回今日' }).click()
    await expect(heading).toHaveText(`${today.year} 年 ${today.month} 月`)
    expect(hydrationErrors).toEqual([])
  } finally {
    for (const path of deletions) {
      const response = await request.delete(path, { headers })
      expect(response.ok(), `清理月曆驗收資料 ${path.split('/').at(-2)}`).toBe(true)
    }
    await request.post('/api/v1/auth/logout', { headers })
  }
})
