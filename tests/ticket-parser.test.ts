import { describe, expect, it } from 'vitest'
import {
  GenericTicketParser,
  IbonTicketParser,
  normalizeTicketDate,
  TicketParserRegistry,
} from '../apps/worker/src/tickets/parser'

describe('票券日期', () => {
  it('保留當地曆日並處理明確標示的民國年份與全形文字', () => {
    expect(normalizeTicketDate('民國１１４年０２月２８日')).toBe('2025-02-28')
    expect(normalizeTicketDate('西元2024/2/29')).toBe('2024-02-29')
  })
  it('不猜測模糊年份或不存在的日期', () => {
    expect(normalizeTicketDate('114/02/28')).toBeUndefined()
    expect(normalizeTicketDate('24/02/28')).toBeUndefined()
    expect(normalizeTicketDate('2025/02/29')).toBeUndefined()
  })
})

describe('票券解析器', () => {
  it('解析明確標示為 TEST 的文字，並保留座位前置零', () => {
    const text = `TEST ibon
活動名稱：TEST 音樂會
演出日期：民國114年02月28日
開演：19:30
場館：TEST 場館
區域：A-01
排數：03
座號：005
票價：NT$ 3,600
票種：TEST`
    expect(new TicketParserRegistry().select(text).type).toBe('ibon')
    expect(new IbonTicketParser().parse(text)).toEqual({
      eventName: 'TEST 音樂會',
      eventDate: '2025-02-28',
      eventTime: '19:30',
      venueName: 'TEST 場館',
      section: 'A-01',
      row: '03',
      seat: '005',
      ticketPrice: '3600',
      currency: 'TWD',
      ticketType: 'TEST',
      ticketPlatform: 'ibon',
    })
  })
  it('不完整資料與未明示的幣別保留未知', () => {
    const parser = new GenericTicketParser()
    const fields = parser.parse('TEST\n票價：500\n12 排 003 號')
    expect(fields).toEqual({ ticketPrice: '500', row: '12', seat: '003' })
    expect(parser.validate(fields)).toHaveLength(2)
    expect(new TicketParserRegistry().select('TEST').type).toBe('generic')
  })
  it('解析 ibon 中英混合欄位、誤讀標點和換行後的值', () => {
    const text = `TEST ibon
活 動 名 稱 ‥ 星 光 之 夜 TEST LIVE
場 館 ﹒

測 試 展 演 中 心 TEST HALL
演 出 日 期 ﹔ 2027/05/16 TIME: 19:30
SECTION﹕A2
03 排 005 號
票 價 ﹔ TWD 3,600`
    expect(new TicketParserRegistry().select(text).parse(text)).toEqual({
      ticketPlatform: 'ibon',
      eventName: '星光之夜 TEST LIVE',
      venueName: '測試展演中心 TEST HALL',
      eventDate: '2027-05-16',
      eventTime: '19:30',
      section: 'A2',
      row: '03',
      seat: '005',
      ticketPrice: '3600',
      currency: 'TWD',
    })
  })
  it('不把下一個標籤填入空白活動名稱，且保留名稱內的標點', () => {
    expect(new IbonTicketParser().parse('TEST ibon\nEVENT ‥\nVENUE：TEST HALL; STUDIO A')).toEqual({
      ticketPlatform: 'ibon',
      venueName: 'TEST HALL; STUDIO A',
    })
  })
  it('不接受格式錯誤的日期、時間與金額', () => {
    const fields = new GenericTicketParser().parse('日期：2025/02/29\n時間：29:30\n票價：1,23')
    expect(fields).toEqual({})
  })
  it('預填任意藝人的海外票券與明示的幣別', () => {
    const text = `TEST
CONCERT NAME: Moonrise TEST Live
藝 人 名 稱 ‥ TEST ARTIST
VENUE: TEST Hall
CITY: Tokyo
COUNTRY: Japan
SHOW DATE: 2027/05/16 START TIME: 7:30 PM
TIME ZONE: Asia/Tokyo
TICKET PLATFORM: TEST Web
ISSUER: TEST Tickets
FLOOR: 2F
SECTION: A2
ROW: 03
SEAT: 005
TICKET TYPE: STANDING
FACE VALUE: JPY 12,500
SERVICE FEE: JPY 500
AMOUNT PAID: TWD 2,800`
    const parser = new TicketParserRegistry().select(text)
    expect(parser.type).toBe('generic')
    expect(parser.parse(text)).toEqual({
      eventName: 'Moonrise TEST Live', artistName: 'TEST ARTIST', venueName: 'TEST Hall', city: 'Tokyo',
      countryCode: 'JP', eventDate: '2027-05-16', eventTime: '19:30', eventTimeZone: 'Asia/Tokyo',
      ticketPlatform: 'TEST Web', ticketIssuer: 'TEST Tickets', floor: '2F', section: 'A2', row: '03', seat: '005',
      ticketType: 'STANDING', isStanding: true, ticketPrice: '12500', serviceFee: '500', currency: 'JPY',
      actualPaidAmount: '2800', actualPaidCurrency: 'TWD',
    })
  })
  it('不替模糊符號推斷幣別，也不把跨幣別費用帶入同一幣別', () => {
    expect(new GenericTicketParser().parse('PRICE: $ 450')).toEqual({ ticketPrice: '450' })
    expect(new GenericTicketParser().parse('PRICE: GBP 65\nSERVICE FEE: USD 10')).toEqual({
      ticketPrice: '65', currency: 'GBP',
    })
    expect(new GenericTicketParser().parse('絡 價 ﹒ TWD 3,600')).toEqual({ ticketPrice: '3600', currency: 'TWD' })
    expect(new GenericTicketParser().parse('絡價：3,600')).toEqual({})
  })
})

import { rankConcert } from '../apps/web/src/lib/wallet-match'
it('日期或城市衝突及 DEMO 場次不可預選', () => {
  const sample = { eventName: 'TEST LIVE', eventDate: '2027-05-16', venueName: 'TEST HALL', city: '台北' }
  const concert = { ...sample, city: '臺北', platforms: [], isDemo: false }
  expect(rankConcert(sample, concert)).toBe(100)
  expect(rankConcert(sample, { ...concert, isDemo: true })).toBeLessThan(100)
  expect(rankConcert(sample, { ...concert, eventDate: '2027-05-17' })).toBe(0)
  expect(rankConcert(sample, { ...concert, city: '高雄' })).toBe(0)
})
it('辨識 ibon 緊排座位、日期與無標籤票價', () => {
  expect(
    new IbonTicketParser().parse('TEST ibon\nTEST 演唱會\n116/05/16 (日) 19:30\n紅A區03排005號\nNT$3,600'),
  ).toMatchObject({
    eventName: 'TEST 演唱會',
    eventDate: '2027-05-16',
    eventTime: '19:30',
    section: '紅A區',
    row: '03',
    seat: '005',
    ticketPrice: '3600',
    currency: 'TWD',
  })
})
