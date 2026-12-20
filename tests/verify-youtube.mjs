import { chromium } from '@playwright/test'

const browser = await chromium.launch()
const page = await browser.newPage()
const youtubeFailures = []
page.on('requestfailed', request => {
  if (/youtube\.com|ytimg\.com|googlevideo\.com/.test(request.url())) {
    youtubeFailures.push({ host: new URL(request.url()).hostname, reason: request.failure()?.errorText })
  }
})
try {
  await page.goto(`${process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8080'}/fan-chant`)
  await page.getByRole('heading', { name: 'Love wins all', exact: true }).click()
  await page.getByText('準備播放', { exact: true }).waitFor({ timeout: 20000 })
  await page.frameLocator('.player-host iframe').getByRole('button', { name: /播放影片|^播放$|Play video|^Play$/i }).first().click({ timeout: 20000 })
  await page.getByText('播放中', { exact: true }).waitFor({ timeout: 20000 })
  await page.locator('.cue-row[aria-current=true]').first().waitFor({ timeout: 20000 })
  console.log('已驗證官方影片播放與實際應援提示。')
} catch (error) {
  const playerError = await page.frameLocator('.player-host iframe').locator('.ytp-error').first()
    .textContent({ timeout: 4000 }).catch(() => null)
  console.error(JSON.stringify({ result: '尚未完成真實播放驗證', error: error.message, playerError, youtubeFailures }))
  process.exitCode = 1
} finally {
  await browser.close()
}
