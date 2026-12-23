/** 解析器只回傳候選欄位，不保留 OCR 原文或視其為使用者確認的資料。 */
export type TicketFields = {
  eventName?: string
  eventDate?: string
  eventTime?: string
  venueName?: string
  section?: string
  row?: string
  seat?: string
  admissionNumber?: string
  ticketPrice?: string
  currency?: string
  ticketType?: string
  ticketPlatform?: string
}

export interface TicketParser {
  readonly type: string
  detect(text: string): boolean
  parse(text: string): TicketFields
  normalize(text: string): string
  validate(fields: TicketFields): string[]
}

/** 以當地曆日處理日期，不建立虛構的 UTC 時間。 */
export function normalizeTicketDate(input: string): string | undefined {
  const text = input.normalize('NFKC').trim()
  const match = text.match(
    /^(?:(民國|西元)\s*)?(\d{2,4})\s*(?:年|[/.-])\s*(\d{1,2})\s*(?:月|[/.-])\s*(\d{1,2})\s*日?$/,
  )
  if (!match) return undefined
  const rawYear = Number(match[2])
  // 未標示民國的三位數年份不自行猜測；兩位數年份同樣保留未知。
  const year = match[1] === '民國' ? rawYear + 1911 : rawYear
  if ((match[1] !== '民國' && match[2]?.length !== 4) || year < 1912 || year > 9999) return undefined
  const month = Number(match[3]),
    day = Number(match[4])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return undefined
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function capture(text: string, pattern: RegExp): string | undefined {
  const value = text.match(pattern)?.[1]?.trim()
  return value || undefined
}

export class GenericTicketParser implements TicketParser {
  readonly type: string = 'generic'
  detect(text: string): boolean {
    return typeof text === 'string'
  }
  normalize(text: string): string {
    return text.normalize('NFKC').replace(/\r\n?/g, '\n')
  }
  parse(input: string): TicketFields {
    const text = this.normalize(input)
    const dateText = capture(
      text,
      /(?:日期|演出日期|活動日期|DATE)\s*[:：]?\s*((?:(?:民國|西元)\s*)?\d{2,4}\s*(?:年|[/.-])\s*\d{1,2}\s*(?:月|[/.-])\s*\d{1,2}\s*日?)/i,
    )
    const time = capture(text, /(?:時間|開演|演出時間|TIME)\s*[:：]?\s*([0-2]?\d:[0-5]\d)/i)
    const amount = capture(text, /(?:票價|PRICE)\s*[:：]?\s*(?:(?:NT\$?|TWD)\s*)?([\d,]+(?:\.\d{1,2})?)/i)
    const validAmount =
      amount && /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(amount) ? amount.replace(/,/g, '') : undefined
    const fields: TicketFields = {
      eventName: capture(text, /(?:活動名稱|節目名稱|EVENT)\s*[:：]\s*([^\n]+)/i),
      eventDate: dateText ? normalizeTicketDate(dateText) : undefined,
      eventTime: time && Number(time.split(':')[0]) < 24 ? time.padStart(5, '0') : undefined,
      venueName: capture(text, /(?:場館|地點|VENUE)\s*[:：]\s*([^\n]+)/i),
      section: capture(text, /(?:區域|區位|SECTION)\s*[:：]\s*([^\n]+)/i),
      row: capture(text, /(?:排數|ROW)\s*[:：]?\s*([\w-]+)/i) ?? capture(text, /(?:^|\s)([\w-]+)\s*排(?:\s|$)/i),
      seat:
        capture(text, /(?:座號|座位|SEAT)\s*[:：]?\s*([\w-]+)/i) ??
        capture(text, /(?:^|\s)([\w-]+)\s*號(?:\s|$)/i),
      admissionNumber: capture(text, /(?:入場序號|入場號碼)\s*[:：]?\s*([\w-]+)/i),
      ticketPrice: validAmount,
      currency: validAmount && /(?:票價|PRICE)\s*[:：]?\s*(?:NT\$?|TWD)\s*[\d,]/i.test(text) ? 'TWD' : undefined,
      ticketType: capture(text, /(?:票種|TICKET TYPE)\s*[:：]\s*([^\n]+)/i),
    }
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as TicketFields
  }
  validate(fields: TicketFields): string[] {
    return [!fields.eventName && '活動名稱需要確認', !fields.eventDate && '活動日期需要確認'].filter(
      (item): item is string => Boolean(item),
    )
  }
}

export class IbonTicketParser extends GenericTicketParser {
  override readonly type = 'ibon'
  override detect(text: string): boolean {
    return /(?:^|[^a-z])i\s*b\s*[o0]\s*n(?![a-z])/i.test(this.normalize(text))
  }
  override parse(text: string): TicketFields {
    const normalized = this.normalize(text)
      .replace(/(?<=\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, '')
      .replace(/(?<=\d)[Oo](?=\d)/g, '0')
    const fields = super.parse(normalized)
    if (!this.detect(text)) return fields
    fields.ticketPlatform = 'ibon'
    const date = normalized.match(/(?:民國\s*)?\d{3,4}[年/.-]\d{1,2}[月/.-]\d{1,2}日?/)
    if (date && !/購票|列印|發售|開賣/.test(normalized.slice(Math.max(0, date.index! - 8), date.index))) {
      fields.eventDate ??= normalizeTicketDate(/^\d{3}\D/.test(date[0]) ? '民國' + date[0] : date[0])
      fields.eventTime ??= capture(
        normalized.slice(date.index! + date[0].length),
        /^[^\n\d]{0,12}((?:[01]\d|2[0-3]):[0-5]\d)/,
      )
    }
    const place = normalized.match(
      /([\p{L}\d-]{1,15}區)?[ \t]*([A-Za-z0-9-]+)\s*排\s*([A-Za-z0-9-]+)\s*(?:號|座)/u,
    )
    if (place) {
      fields.section ??= place[1]
      fields.row = place[2]
      fields.seat = place[3]
    }
    fields.eventName ??= normalized
      .split('\n')
      .map((l) => l.trim())
      .find((l) => /演唱會|音樂會|concert|world tour/i.test(l) && l.length <= 100 && !/\d{9}/.test(l))
    fields.venueName ??= capture(normalized, /^([^\n:]{1,35}(?:巨蛋|體育館|體育場|展演中心|Arena))\s*$/im)
    const price = capture(normalized, /(?:NT\$|TWD)\s*((?:\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.\d{1,2})?)(?![\d,])/i)
    if (price && !fields.ticketPrice) {
      fields.ticketPrice = price.replace(/,/g, '')
      fields.currency = 'TWD'
    }
    return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
  }
}

export class TicketParserRegistry {
  constructor(private readonly parsers: TicketParser[] = [new IbonTicketParser(), new GenericTicketParser()]) {}
  select(text: string): TicketParser {
    return this.parsers.find((parser) => parser.detect(text)) ?? new GenericTicketParser()
  }
}
