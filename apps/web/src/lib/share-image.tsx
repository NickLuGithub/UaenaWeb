import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { ConcertItem } from '@uaena/shared'
import { calendarDateLabel } from './calendar'
import { flagCode } from './flags'
import { shareSize, siteName } from './seo'
import { countryLabel, formatTime } from './time'

let shareFont: Promise<Buffer> | undefined
const flagSize = { width: 56, height: 42 } as const

async function flagImage(country?: string) {
  const code = flagCode(country)
  if (!code) return undefined
  try {
    const svg = await readFile(join(process.cwd(), 'public/flags', `${code}.svg`), 'utf8')
    // 旗幟的來源檔只指定 viewBox，分享圖渲染器另需要明確的像素尺寸。
    const sized = svg.replace('<svg ', `<svg width="${flagSize.width}" height="${flagSize.height}" `)
    return `data:image/svg+xml;base64,${Buffer.from(sized).toString('base64')}`
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function truncate(text: string, max: number) {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim())
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('')}…`
}

export function concertShareText(item: ConcertItem, now = Date.now()) {
  const date = item.startsAt ? formatTime(item.startsAt, item.venue.timeZone)
    : item.calendarDate ? `${calendarDateLabel(item.calendarDate)} · 開演時間待公布` : '日期待公布'
  const sales = (item.isDemo || item.tour.isDemo ? [] : item.ticketSales).flatMap(ticket =>
    ticket.announcementSource && ticket.startsAt && ticket.status !== 'POSTPONED' ? [{ ...ticket, startsAt: ticket.startsAt }] : [])
    .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))
  const sale = sales.find(ticket => Date.parse(ticket.startsAt) >= now) ?? sales.at(-1)
  return {
    title: item.title,
    label: item.isDemo || item.tour.isDemo ? 'DEMO · 示範場次' : `${item.venue.city} · ${countryLabel(item.venue.country)}`,
    date,
    detail: sale ? `${sale.name}${sale.platform ? ` · ${sale.platform}` : ''} · ${formatTime(sale.startsAt, item.venue.timeZone)}（場館當地）` : undefined,
    country: item.venue.country,
  }
}

export async function shareImage({ title, label, date, detail, country }: {
  title: string; label: string; date?: string; detail?: string; country?: string
}) {
  shareFont ??= readFile(join(process.cwd(), 'share-assets', 'NotoSansCJKtc-Regular.otf'))
  const [font, flag] = await Promise.all([shareFont, flagImage(country)])
  return new ImageResponse(
    <div style={{
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      padding: '62px 76px', color: '#fff9f6', fontFamily: 'Noto CJK',
      background: '#33223f',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, color: '#eccef5', fontSize: 30 }}>
        {flag && <img src={flag} width={flagSize.width} height={flagSize.height} alt="" style={{ ...flagSize, flexShrink: 0 }} />}
        <div>{truncate(label, 34)}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: title.length > 28 ? 52 : 64, lineHeight: 1.17, wordBreak: 'break-all' }}>{truncate(title, 52)}</div>
        {date && <div style={{ fontSize: 34, color: '#fae5ff' }}>{truncate(date, 42)}</div>}
        {detail && <div style={{ fontSize: 28, color: '#f6dbf6', wordBreak: 'break-all' }}>{truncate(detail, 64)}</div>}
      </div>
      <div style={{ display: 'flex', borderTop: '2px solid #ac7eb6', paddingTop: 22, color: '#f6dbf6', fontSize: 27 }}>{label === siteName ? '非官方粉絲網站' : siteName}</div>
    </div>,
    {
      ...shareSize, fonts: [{ name: 'Noto CJK', data: font, weight: 400 }],
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}
