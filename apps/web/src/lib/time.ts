export function remaining(instant: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(instant) - now) / 1000))
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
}
export function formatTime(instant: string | null, timeZone?: string) {
  if (!instant) return '尚未公布'
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone, hourCycle: 'h23'
  }).format(new Date(instant))
}
export function formatDate(instant: string | null, timeZone?: string) {
  return instant ? new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(instant)) : '尚未公布'
}
const regionNames = new Intl.DisplayNames(['zh-TW'], { type: 'region' })
// 各執行環境的地區名稱資料版本不同，固定曾出現 SSR 差異的名稱。
const regionLabels = new Map([
  ['FK', '福克蘭群島'], ['HK', '香港'], ['MO', '澳門'], ['PS', '巴勒斯坦'],
])
export function countryLabel(country: string | null | undefined) {
  const code = country?.trim().toUpperCase() ?? ''
  if (!/^[A-Z]{2}$/.test(code)) return '國家或地區未提供'
  return regionLabels.get(code) ?? regionNames.of(code) ?? code
}
export const cueTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`
