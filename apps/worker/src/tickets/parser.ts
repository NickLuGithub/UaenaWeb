/** 解析器只回傳候選欄位，不保留 OCR 原文或視其為使用者確認的資料。 */
export type TicketFields = {
  eventName?: string
  artistName?: string
  city?: string
  countryCode?: string
  eventTimeZone?: string
  eventType?: string
  eventDate?: string
  eventTime?: string
  venueName?: string
  section?: string
  floor?: string
  isStanding?: boolean
  row?: string
  seat?: string
  admissionNumber?: string
  ticketPrice?: string
  currency?: string
  ticketType?: string
  ticketPlatform?: string
  ticketIssuer?: string
  serviceFee?: string
  otherFee?: string
  actualPaidAmount?: string
  actualPaidCurrency?: string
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

const textLabels = {
  eventName: '活動名稱|節目名稱|演唱會名稱|CONCERT NAME|EVENT NAME|EVENT',
  artistName: '演出藝人|表演者|藝人(?:名稱)?|歌手|ARTIST(?: NAME)?|PERFORMER|HEADLINER',
  venueName: '演出場館|場館|場地|地點|VENUE',
  city: '城市|CITY',
  countryCode: '國家(?:代碼)?|COUNTRY(?: CODE)?',
  eventTimeZone: '時區|TIME ?ZONE|TZ',
  eventType: '活動類型|EVENT TYPE',
  section: '區域|區位|座位區|SECTION|BLOCK',
  floor: '樓層|FLOOR|LEVEL',
  row: '排數|ROW',
  seat: '座號|座位|SEAT(?: NO\\.?)?',
  admissionNumber: '入場序號|入場號碼|ADMISSION (?:NO\\.?|NUMBER)',
  ticketType: '票種|TICKET TYPE',
  ticketPlatform: '售票平台|TICKET PLATFORM|PLATFORM',
  ticketIssuer: '發行來源|發行者|TICKET ISSUER|ISSUER',
}
const dateLabel = '演出日期|活動日期|開演日期|日期|SHOW DATE|EVENT DATE|DATE'
const timeLabel = '演出時間|開演時間|開演|時間|SHOW TIME|START TIME|TIME'
const priceLabel = '票面價格|票價|FACE VALUE|TICKET PRICE|PRICE'
const misreadPriceLabel = '絡價'
const currencyLabel = '幣別|貨幣|CURRENCY'
const serviceFeeLabel = '手續費|SERVICE FEE'
const otherFeeLabel = '其他費用|OTHER FEE'
const paidLabel = '實際入帳金額|實付金額|AMOUNT PAID'
const paidCurrencyLabel = '入帳幣別|實付幣別|PAID CURRENCY'
const standingLabel = '座位類型|席別|SEATING'
const labels = [
  ...Object.values(textLabels), dateLabel, timeLabel, priceLabel, misreadPriceLabel, currencyLabel,
  serviceFeeLabel, otherFeeLabel, paidLabel, paidCurrencyLabel, standingLabel,
].join('|')
const labelWithSeparator = new RegExp('^(' + labels + ')[ \\t]*(?::|[;·‧•。]|\\.{1,3})[ \\t]*', 'i')
const knownLabel = new RegExp('^(?:' + labels + ')(?:[ \\t]*:|[ \\t]*$)', 'i')
const blankLabel = new RegExp('^(?:' + labels + '):[ \\t]*$', 'i')
const currencies = new Set(Intl.supportedValuesOf('currency'))
const timeZones = new Set([...Intl.supportedValuesOf('timeZone'), 'Asia/Taipei', 'UTC'])
const currencySymbols: Record<string, string> = { 'NT$': 'TWD', NT: 'TWD', 'US$': 'USD', 'HK$': 'HKD', 'JP¥': 'JPY', 'CN¥': 'CNY', '₩': 'KRW', '€': 'EUR' }
const countries: Record<string, string> = {
  臺灣: 'TW', 台灣: 'TW', TAIWAN: 'TW', 日本: 'JP', JAPAN: 'JP',
  韓國: 'KR', 南韓: 'KR', 'SOUTH KOREA': 'KR', 香港: 'HK', 'HONG KONG': 'HK',
  'UNITED STATES': 'US', 'UNITED KINGDOM': 'GB', SINGAPORE: 'SG',
}

function readLabel(text: string, label: string, separator: 'required' | 'optional' = 'required') {
  const value = capture(text, new RegExp('^(?:' + label + ')' +
    (separator === 'required' ? '[ \\t]*:[ \\t]*' : '(?:[ \\t]*:[ \\t]*|[ \\t]+)') + '([^\\n]+)', 'im'))
  return value && value.length <= 200 ? value : undefined
}

function parseCurrency(value?: string) {
  const code = value?.trim().toUpperCase()
  return code ? currencySymbols[code] ?? (currencies.has(code) ? code : undefined) : undefined
}

function parseAmount(value?: string) {
  const match = value?.match(
    /^(?:([A-Z]{3}|NT\$?|US\$|HK\$|JP¥|CN¥|[€₩$¥])\s*)?(\d{1,3}(?:,\d{3})+|\d{1,10})(\.\d{1,2})?(?:\s*([A-Z]{3}|元))?$/i,
  )
  if (!match) return {}
  const amount = (match[2]! + (match[3] || '')).replace(/,/g, '')
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)) return {}
  const prefix = parseCurrency(match[1]), suffix = parseCurrency(match[4])
  return { amount, currency: prefix && suffix && prefix !== suffix ? undefined : prefix ?? suffix }
}

function parseTime(value?: string) {
  const clock = value?.match(/^([0-2]?\d):([0-5]\d)(?:[ \t]*(AM|PM))?(?=[ \t]|$)/i)
  if (!clock) return undefined
  const hour = Number(clock[1])
  const period = clock[3]?.toUpperCase()
  if (period ? hour < 1 || hour > 12 : hour > 23) return undefined
  const localHour = period ? (hour % 12) + (period === 'PM' ? 12 : 0) : hour
  return String(localHour).padStart(2, '0') + ':' + clock[2]
}
function readTime(text: string) {
  return parseTime(capture(text, new RegExp('^(?:' + timeLabel + ')(?:[ \\t]*:[ \\t]*|[ \\t]+)(\\d[^\\n]*)', 'im')))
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
    const lines = this.normalize(input)
      .replace(/(?<=\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      // OCR 常把冒號讀成點或分號。只有已知的行首欄位可套用這項修正。
      .map((line) => line.replace(labelWithSeparator, '$1: '))
    for (let index = 0; index < lines.length - 1; index++) {
      const line = lines[index]!, next = lines[index + 1]!
      if (blankLabel.test(line) && !knownLabel.test(next)) {
        lines[index] = line + next
        lines[index + 1] = ''
      }
    }
    const text = lines.filter((line) => !blankLabel.test(line)).join('\n')
    const fields: TicketFields = Object.fromEntries(
      Object.entries(textLabels).map(([key, label]) => [key, readLabel(text, label)]),
    )
    const rawCountry = fields.countryCode?.toUpperCase()
    fields.countryCode = rawCountry && (countries[rawCountry] ?? (/^[A-Z]{2}$/.test(rawCountry) ? rawCountry : undefined))
    if (!fields.eventTimeZone || !timeZones.has(fields.eventTimeZone)) fields.eventTimeZone = undefined
    const printedDate = readLabel(text, dateLabel, 'optional')
    const dateText = printedDate?.match(
      /^(?:(?:民國|西元)\s*)?\d{2,4}\s*(?:年|[/.-])\s*\d{1,2}\s*(?:月|[/.-])\s*\d{1,2}(?!\d)\s*日?/,
    )?.[0]
    fields.eventDate = dateText ? normalizeTicketDate(dateText) : undefined
    const afterDate = dateText && printedDate?.slice(dateText.length).trim()
    fields.eventTime = readTime(text) ?? (afterDate ? readTime(afterDate) : undefined)
    fields.eventName ??= lines.find(
      (line) => !knownLabel.test(line) && /演唱會|音樂會|\bconcert\b|\bworld tour\b/i.test(line) &&
        line.length <= 100 && !/\d{9}/.test(line),
    )
    fields.venueName ??= capture(text, /^([^\n:]{1,35}(?:巨蛋|體育館|體育場|展演中心|Arena))\s*$/im)
    fields.row ??= readLabel(text, textLabels.row, 'optional') ?? capture(text, /(?:^|\s)([\w-]+)\s*排(?:\s|$)/i)
    fields.seat ??= readLabel(text, textLabels.seat, 'optional') ?? capture(text, /(?:^|\s)([\w-]+)\s*號(?:\s|$)/i)
    fields.admissionNumber ??= readLabel(text, textLabels.admissionNumber, 'optional')
    const standing = readLabel(text, standingLabel) ?? fields.ticketType
    if (standing && /^(?:站席|搖滾站區|standing)(?:$|\s)/i.test(standing)) fields.isStanding = true

    const printedPrice = parseAmount(readLabel(text, priceLabel, 'optional'))
    const recoveredPrice = parseAmount(readLabel(text, misreadPriceLabel))
    const price = !printedPrice.amount && recoveredPrice.currency ? recoveredPrice : printedPrice
    const serviceFee = parseAmount(readLabel(text, serviceFeeLabel, 'optional'))
    const otherFee = parseAmount(readLabel(text, otherFeeLabel, 'optional'))
    const currency = parseCurrency(readLabel(text, currencyLabel)) ?? price.currency ?? serviceFee.currency ?? otherFee.currency
    fields.currency = currency
    fields.ticketPrice = !price.currency || price.currency === currency ? price.amount : undefined
    fields.serviceFee = !serviceFee.currency || serviceFee.currency === currency ? serviceFee.amount : undefined
    fields.otherFee = !otherFee.currency || otherFee.currency === currency ? otherFee.amount : undefined
    const paid = parseAmount(readLabel(text, paidLabel, 'optional'))
    fields.actualPaidAmount = paid.amount
    fields.actualPaidCurrency = paid.currency ?? parseCurrency(readLabel(text, paidCurrencyLabel))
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
    const price = capture(normalized, /^[ \t]*(?:NT\$|TWD)[ \t]*((?:\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.\d{1,2})?)[ \t]*$/im)
    if (price && !fields.ticketPrice && (!fields.currency || fields.currency === 'TWD')) {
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
