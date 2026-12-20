export const firstMonth = '0001-01'
export const lastMonth = '9999-12'
export const validMonth = (value: string) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= firstMonth && value <= lastMonth

export function todayDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function shiftMonth(month: string, distance: number) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + distance)
  return date.toISOString().slice(0, 7)
}

export function monthDays(month: string) {
  const start = new Date(`${month}-01T00:00:00Z`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  const leading = start.getUTCDay()
  const count = end.getUTCDate()
  return Array.from({ length: Math.ceil((leading + count) / 7) * 7 }, (_, index) => {
    const day = index - leading + 1
    return day > 0 && day <= count ? { day, date: `${month}-${String(day).padStart(2, '0')}` } : null
  })
}

const labelFormatter = new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC',
})

export function calendarDateLabel(date: string) {
  return labelFormatter.format(new Date(`${date}T00:00:00Z`))
}
