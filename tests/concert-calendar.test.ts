import { expect, it } from 'vitest'
import { concertDate, concertMonthRange, concertSaleStatus } from '../apps/api/src/concert-schedule'
import { monthDays, shiftMonth, validMonth } from '../apps/web/src/lib/calendar'
import { adminSchemas, concertQuery } from '../packages/validation/src'

it('依場館時區跨月安排行程，涵蓋 UTC 前一天及隔一天', () => {
  expect(concertDate(new Date('2027-01-31T16:30:00Z'), null, 'Asia/Taipei')).toBe('2027-02-01')
  expect(concertDate(new Date('2027-03-01T07:30:00Z'), null, 'America/Los_Angeles')).toBe('2027-02-28')
  expect(concertDate(new Date('2027-07-01T07:30:00Z'), null, 'America/Los_Angeles')).toBe('2027-07-01')
  const { early, late } = concertMonthRange('2027-02')
  expect(early.toISOString()).toBe('2027-01-31T00:00:00.000Z')
  expect(late.toISOString()).toBe('2027-03-02T00:00:00.000Z')
})

it('已確認的日期維持為純日期，未公布日期保留空值', () => {
  const date = new Date('2027-04-17T00:00:00Z')
  expect(concertDate(null, date, 'America/Los_Angeles')).toBe('2027-04-17')
  expect(concertDate(null, null, 'Asia/Taipei')).toBeNull()
})

it('月曆涵蓋閏年的最後一日，並可正確跨年', () => {
  expect(shiftMonth('2027-12', 1)).toBe('2028-01')
  expect(shiftMonth('2028-01', -1)).toBe('2027-12')
  expect(monthDays('2028-02').filter(Boolean)).toHaveLength(29)
  expect(monthDays('2028-02').filter(Boolean).at(-1)?.date).toBe('2028-02-29')
  expect(validMonth('2027-2')).toBe(false)
  expect(validMonth('2027-13')).toBe(false)
})

it('同場售票依開賣與截止時間更新，有任何階段開賣時顯示售票中', () => {
  const startsAt = new Date('2027-01-01T12:00:00Z')
  const endsAt = new Date('2027-01-02T12:00:00Z')
  const phase = { status: 'ANNOUNCED' as const, startsAt, endsAt }
  expect(concertSaleStatus([phase], new Date('2027-01-01T11:59:00Z'))).toBe('UPCOMING')
  expect(concertSaleStatus([phase, { ...phase, status: 'SOLD_OUT' }], startsAt)).toBe('OPEN')
  expect(concertSaleStatus([phase], endsAt)).toBe('CLOSED')
  expect(concertSaleStatus([{ ...phase, endsAt: null }], endsAt)).toBe('ANNOUNCED')
  expect(concertSaleStatus([], startsAt)).toBe('UPCOMING')
  expect(concertSaleStatus([{ ...phase, status: 'POSTPONED' }], endsAt)).toBe('POSTPONED')
  expect(concertSaleStatus([{ ...phase, status: 'SOLD_OUT' }], endsAt)).toBe('SOLD_OUT')
})

it('拒絕無效年月、混用查詢模式及不存在的活動日期', () => {
  expect(concertQuery.safeParse({ month: '2027-02', country: 'TW', saleStatus: 'OPEN' }).success).toBe(true)
  expect(concertQuery.safeParse({ month: '2027-02', schedule: 'undated' }).success).toBe(false)
  expect(concertQuery.safeParse({ month: '2027-13' }).success).toBe(false)
  const tourId = '14ea22cd-619c-4ece-8646-466312c9800d'
  expect(adminSchemas.concerts.safeParse({
    tourId, venueId: tourId, title: '演出', localDate: '2027-02-29',
  }).success).toBe(false)
})
