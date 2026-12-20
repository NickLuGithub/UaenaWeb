import { describe, it, expect } from 'vitest'
import { cueAt, playerState, seekSeconds } from '../apps/web/src/lib/chant'
import { formatTime, remaining } from '../apps/web/src/lib/time'
import { adminSchemas, concertQuery, timeZone, validCueOrder } from '../packages/validation/src'

const cues = [
  { id: 'one', startMs: 1500, endMs: 2700, korean: '하나', romanization: null, mandarin: null },
  { id: 'two', startMs: 3000, endMs: 5000, korean: '둘', romanization: null, mandarin: null }
]
describe('應援時間軸', () => {
  it('採用半開區間並找出目前與下一段', () => {
    expect(cueAt(cues, 1499, 0)).toMatchObject({ current: undefined, next: cues[0], countdownMs: 1 })
    expect(cueAt(cues, 1500, 0)).toMatchObject({ current: cues[0], next: cues[1], countdownMs: 1500 })
    expect(cueAt(cues, 2700, 0)).toMatchObject({ current: undefined, next: cues[1], countdownMs: 300 })
    expect(cueAt(cues, 5000, 0)).toMatchObject({ current: undefined, next: undefined, countdownMs: null })
  })
  it('偏移時間也會反映在跳轉目標，並將負值限制為零', () => {
    expect(cueAt(cues, 1100, 400).current?.id).toBe('one')
    expect(seekSeconds(1500, 400)).toBe(1.1)
    expect(seekSeconds(1500, 2000)).toBe(0)
  })
  it('驗證整數、排序並拒絕重疊', () => {
    expect(validCueOrder(cues)).toBe(true)
    expect(validCueOrder([...cues].reverse())).toBe(false)
    expect(validCueOrder([{ startMs: 0, endMs: 3 }, { startMs: 2, endMs: 4 }])).toBe(false)
    expect(validCueOrder([{ startMs: 0.3, endMs: 2 }])).toBe(false)
    expect(validCueOrder([{ startMs: 0, endMs: 0 }])).toBe(false)
  })
  it('映射 YouTube 回報的狀態', () => {
    expect([-1, 0, 1, 2, 3, 5].map(playerState)).toEqual(['ready', 'ended', 'playing', 'paused', 'buffering', 'ready'])
  })
})
describe('售票時間與輸入驗證', () => {
  it('倒數以 UTC 時間戳計算，跨時區的等值時間結果相同', () => {
    const now = Date.parse('2027-01-02T00:00:00Z')
    expect(remaining('2027-01-02T09:01:01+09:00', now)).toEqual([0, 0, 1, 1])
    expect(remaining('2027-01-01T16:01:01-08:00', now)).toEqual([0, 0, 1, 1])
    expect(remaining('2027-01-02T00:00:00Z', now)).toEqual([0, 0, 0, 0])
  })
  it('呈現 IANA 時區與夏令時間', () => {
    expect(formatTime('2027-07-02T01:30:00Z', 'America/Los_Angeles')).toContain('18:30')
    expect(formatTime('2027-07-02T01:30:00Z', 'Asia/Taipei')).toContain('09:30')
    expect(formatTime(null)).toBe('尚未公布')
    expect(timeZone.safeParse('+05:30').success).toBe(false)
  })
  it('拒絕超額分頁、缺少幣別、倒置時段與非 HTTPS 網址', () => {
    const concertId = '14ea22cd-619c-4ece-8646-466312c9800d'
    expect(concertQuery.safeParse({ limit: 51 }).success).toBe(false)
    expect(adminSchemas.tickets.safeParse({ concertId, name: '測試', priceMin: '3000' }).success).toBe(false)
    expect(adminSchemas.tickets.safeParse({ concertId, name: '測試', startsAt: '2027-01-01T13:00:00+08:00', endsAt: '2027-01-01T12:00:00+08:00' }).success).toBe(false)
    expect(adminSchemas.sources.safeParse({ name: '測試', url: 'javascript:alert(1)' }).success).toBe(false)
  })
})
