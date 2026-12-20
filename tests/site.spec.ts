import { expect, test } from '@playwright/test'
import type { ConcertItem, Page } from '../packages/shared/src/index'

test('桌面首頁、搜尋、篩選與兩種時區', async ({ page, request }) => {
  expect((await request.get('/health/ready')).ok()).toBe(true)
  const spec = await request.get('/api/v1/docs/json')
  expect(spec.ok()).toBe(true)
  expect((await spec.json()).paths['/api/v1/news']).toBeTruthy()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /與 IU 一起\s*發光/ })).toBeVisible()
  await expect(page.locator('[aria-label="售票倒數"]')).toBeVisible()
  await expect(page.getByRole('heading', { name: '官方 YouTube 影片' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/home-desktop.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('navigation', { name: '主導覽', exact: true }).getByText('最新消息').click()
  await page.getByRole('searchbox').fill('Love wins all')
  await expect(page.getByRole('heading', { name: /重溫.*Love wins all/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: '巡演資訊與售票閱讀指南' })).toHaveCount(0)
  await page.getByRole('heading', { name: /重溫.*Love wins all/ }).click()
  await expect(page.getByText('原文語言')).toBeVisible()
  const taiwan = await request.get('/api/v1/concerts?country=TW&limit=50')
  const fixtures: Page<ConcertItem> = await taiwan.json()
  const concert = fixtures.items.find(item => item.startsAt && item.ticketSales.length)
  if (!concert) throw new Error('沒有具備售票紀錄的臺灣演出可供驗收')
  await page.goto('/concerts?view=list')
  await page.getByLabel('國家或地區 · 全部國家').click()
  await page.getByRole('group', { name: '國家或地區', exact: true }).getByRole('button', { name: /台灣|臺灣/ }).click()
  await page.getByLabel('城市', { exact: true }).selectOption(concert.venue.city)
  const card = page.getByRole('heading', { name: concert.title, exact: true })
  await expect(card).toBeVisible()
  await card.click()
  await expect(page.getByText(`活動所在地 · ${concert.venue.timeZone}`).first()).toBeVisible()
  await expect(page.getByText('你的本地時間').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: concert.ticketSales[0]?.name }).first()).toBeVisible()
})

test('手機、平板與深色模式沒有橫向溢位', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: '手機主導覽' })).toBeVisible()
  await page.getByRole('button', { name: '切換深色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { name: '熱門應援歌曲' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/home-mobile.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('navigation', { name: '手機主導覽' }).getByText('應援練習').click()
  await page.getByRole('heading', { name: 'Love wins all', exact: true }).click()
  await expect(page.getByRole('heading', { name: '應援提示' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/concerts')
  await expect(page.getByRole('heading', { name: '巡迴演唱會' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('使用可控制的 YouTube IFrame API 替身驗證同步、暫停、緩衝、跳轉及錯誤', async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({ contentType: 'application/javascript', body: `
    window.YT = { Player: class {
      constructor(node, config) {
        const iframe = document.createElement('iframe');
        node.replaceWith(iframe);
        this.iframe = iframe;
        this.time = 0;
        window.playerFixture = {
          set: (time, state) => { this.time = time; config.events.onStateChange({ target: this, data: state }); },
          tick: time => { this.time = time; },
          error: code => config.events.onError({ data: code }),
        };
        setTimeout(() => config.events.onReady({ target: this }), 0);
      }
      getCurrentTime() { return this.time; }
      getIframe() { return this.iframe; }
      seekTo(time) { this.time = time; window.lastSeek = time; }
      destroy() { this.iframe.remove(); }
    }};
    window.onYouTubeIframeAPIReady();
  ` }))
  await page.route('**/api/v1/songs/*/chants', async route => {
    const response = await route.fetch()
    const versions = await response.json()
    if (versions.items.length === 1) {
      const original = versions.items[0]
      versions.items.push({
        ...original, id: 'alternate-demo-version', name: '切換版本測試',
        songVideo: { ...original.songVideo, youtubeId: 'DEMOfixture' },
      })
    }
    await route.fulfill({ response, json: versions })
  })
  await page.goto('/fan-chant')
  await page.getByRole('heading', { name: 'Love wins all', exact: true }).click()
  await expect(page.getByText('準備播放')).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'playerFixture').set(2.2, 1))
  await expect(page.locator('[aria-current=true].cue-row')).toContainText('하나, 둘!')
  await expect(page.getByText('播放中', { exact: true })).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'playerFixture').set(7, 3))
  await expect(page.getByText('影片緩衝中')).toBeVisible()
  await expect(page.locator('[aria-current=true].cue-row')).toContainText('하나, 둘!')
  await page.evaluate(() => Reflect.get(window, 'playerFixture').set(2.2, 2))
  await expect(page.getByText('已暫停')).toBeVisible()
  await page.locator('.cue-row').nth(1).click()
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'lastSeek'))).toBe(5.8)
  await expect(page.locator('[aria-current=true].cue-row')).toContainText('우애나, 함께!')
  await page.evaluate(() => Reflect.get(window, 'playerFixture').set(13.2, 0))
  await expect(page.getByText('練習完成')).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'playerFixture').error(101))
  await expect(page.getByRole('alert')).toContainText('101')
  await page.getByLabel('應援版本').selectOption({ index: 1 })
  await expect(page.getByText('準備播放')).toBeVisible()
})

test('管理員登入、新增與編輯新聞、下架，並拒絕未授權與缺少 CSRF 的請求', async ({ page, request }) => {
  expect((await request.get('/api/v1/admin/news')).status()).toBe(401)
  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) throw new Error('需要本機初始化的管理員帳密')
  await page.goto('/admin')
  await page.getByLabel('電子郵件').fill(email)
  await page.getByLabel('密碼').fill(password)
  await page.getByRole('button', { name: '登入', exact: true }).click()
  await expect(page.getByRole('heading', { name: '內容管理' })).toBeVisible()
  const origin = new URL(page.url()).origin
  expect((await page.request.post('/api/v1/admin/news', { headers: { origin }, data: {} })).status()).toBe(403)
  const suffix = Date.now()
  const slug = `validation-${suffix}`
  const title = `自動驗收 ${suffix}`
  await page.getByRole('button', { name: '新增', exact: true }).click()
  await page.getByLabel('標題').fill(title)
  await page.getByLabel('網址代稱').fill(slug)
  await page.locator('#sourceId').selectOption({ index: 1 })
  await page.getByLabel('原始來源網址').fill('https://www.youtube.com/@dlwlrma')
  await page.getByLabel('繁體中文摘要').fill('暫時性的驗收資料')
  await page.getByLabel('內文').fill('此筆資料會在測試完成時刪除。')
  await page.getByLabel('標示為 DEMO').check()
  await page.getByLabel('發布狀態').selectOption('PUBLISHED')
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByText(title, { exact: true })).toBeVisible()
  expect((await request.get(`/api/v1/news/${slug}`)).ok()).toBe(true)
  const row = page.locator('.admin-rows > div').filter({ hasText: title })
  await row.getByRole('button', { name: '編輯' }).click()
  await page.getByLabel('發布狀態').selectOption('DRAFT')
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByText('草稿', { exact: true })).toBeVisible()
  expect((await request.get(`/api/v1/news/${slug}`)).status()).toBe(404)
  await row.getByRole('button', { name: '編輯' }).click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '刪除' }).click()
  await expect(row).toHaveCount(0)
  await page.getByRole('link', { name: '操作紀錄' }).click()
  await expect(page.getByText('刪除 · 新聞').first()).toBeVisible()
  await page.getByRole('button', { name: '登出' }).click()
  await expect(page.getByRole('heading', { name: '管理員登入' })).toBeVisible()
})
