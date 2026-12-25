'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, api } from '../lib/api'
import type { SessionInfo } from '@uaena/shared'
import { DataState, PageTitle, SearchBox, Pagination } from '../components/common'
import { Button } from '../components/ui/button'

import Link from 'next/link'
import { Login } from './admin'
import { Scan, PrivatePreview, upload } from './wallet-scan'
import { CountryFlag } from '../components/country-flag'
import { LanguageText } from '../components/language-text'
import { MonthJump } from '../components/concerts/concert-calendar'
import { monthDays, todayDate } from '../lib/calendar'
import { rankConcert } from '../lib/wallet-match'

type Ticket = {
  concertId: string | null
  userConcertId: string | null
  userConcert?: { eventName: string; eventDate: string | null; countryCode: string | null } | null
  eventTimeZone: string | null
  eventTime: string | null
  eventLocalTime: string | null
  eventStartAt: string | null
  ticketType: string | null
  ticketIssuer: string | null
  isStanding: boolean
  actualPaidAmount: string | null
  actualPaidCurrency: string | null
  exchangeRate: string | null
  exchangeRateSource: string | null
  serviceFee: string | null
  otherFee: string | null

  id: string
  eventName: string
  artistName: string
  eventDate: string | null
  countryCode: string | null
  city: string | null
  venueName: string | null
  eventType: string | null
  ticketPlatform: string | null
  section: string | null
  floor: string | null
  row: string | null
  seat: string | null
  admissionNumber: string | null
  ticketPrice: string | null
  currency: string | null
  ticketStatus: string
  isFavorite: boolean
  notes: string | null
}
type Page = { items: Ticket[]; total: number; page: number; limit: number }
const statuses: Record<string, string> = {
  PURCHASED: '已購票',
  ATTENDED: '已參加',
  REFUNDED: '已退票',
  CANCELLED: '已取消',
  ARCHIVED: '已封存',
}
const fields = [
  ['eventName', '活動名稱', 'text'],
  ['artistName', '藝人名稱', 'text'],
  ['eventDate', '活動當地日期', 'date'],
  ['eventTime', '當地開演時間', 'time'],
  ['eventTimeZone', '時區（如 Asia/Taipei）', 'text'],
  ['ticketType', '票種', 'text'],
  ['ticketIssuer', '發行來源', 'text'],
  ['actualPaidAmount', '實際入帳金額', 'text'],
  ['actualPaidCurrency', '入帳幣別', 'text'],
  ['exchangeRate', '匯率', 'text'],
  ['exchangeRateSource', '匯率來源', 'text'],
  ['serviceFee', '手續費', 'text'],
  ['otherFee', '其他費用', 'text'],
  ['countryCode', '國家代碼（例如 TW）', 'text'],
  ['city', '城市', 'text'],
  ['venueName', '場館', 'text'],
  ['eventType', '活動類型', 'text'],
  ['ticketPlatform', '售票平台', 'text'],
  ['section', '區域', 'text'],
  ['floor', '樓層', 'text'],
  ['row', '排數', 'text'],
  ['seat', '座號', 'text'],
  ['admissionNumber', '入場序號', 'text'],
  ['ticketPrice', '票面價格', 'text'],
  ['currency', '幣別（例如 TWD）', 'text'],
] as const

type Candidate = Pick<
  Ticket,
  'artistName' | 'eventName' | 'eventDate' | 'city' | 'venueName' | 'countryCode' | 'eventTimeZone'
> & { concertId: string; platforms: string[]; isDemo: boolean }
type Job = {
  status: string
  maxAttempts: number
  attempts: number
  errorCode?: string | null
  ticket?: { id: string }
  result?: { parsedFields: Partial<Ticket>; fieldConfidence: Record<string, string>; parserType: string }
}
function Editor({
  initial,
  csrf,
  jobId,
  job,
}: {
  initial: Partial<Ticket>
  csrf: string
  jobId?: string
  job?: Job
}) {
  const concerts = useQuery({ queryKey: ['wallet-concerts'], queryFn: () => api<Candidate[]>('/wallet/concerts') })
  const ranked = (concerts.data ?? [])
    .map((c) => ({ ...c, score: rankConcert(initial, c) }))
    .sort((a, b) => b.score - a.score)
  const [choice, choose] = useState<string>()
  const selected =
    choice ??
    initial.concertId ??
    (jobId && ranked[0]?.score === 100 && ranked[1]?.score !== 100 ? ranked[0].concertId : '')
  const concert = ranked.find((c) => c.concertId === selected)
  const ticket = {
    ...initial,
    ...(choice === undefined && initial.id ? {} : concert),
    ...(jobId && initial.eventName ? { eventName: initial.eventName } : {}),
  }
  ticket.eventTime ??= initial.eventLocalTime
  if (!ticket.eventTime && initial.eventStartAt && initial.eventTimeZone)
    ticket.eventTime = new Date(initial.eventStartAt).toLocaleTimeString('en-GB', {
      timeZone: initial.eventTimeZone,
      hour: '2-digit',
      minute: '2-digit',
    })
  const close = () => location.assign('/wallet')

  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (body: object) => {
      const save = (allowDuplicate: boolean) =>
        api<Ticket>(
          jobId
            ? '/wallet/ocr/jobs/' + jobId + '/confirm'
            : '/wallet/tickets' + (initial.id ? '/' + initial.id : ''),
          {
            method: initial.id ? 'PATCH' : 'POST',
            headers: { 'x-csrf-token': csrf },
            body: JSON.stringify(initial.id ? body : { ...body, allowDuplicate }),
          },
        )
      try {
        return await save(false)
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status === 409 &&
          err.message.startsWith('可能重複') &&
          confirm(err.message + '，仍要加入？')
        )
          return save(true)
        throw err
      }
    },
    onSuccess: (saved) => {
      client.removeQueries({ queryKey: ['wallet'] })
      location.assign('/wallet/' + saved.id)
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const values = Object.fromEntries(fields.map(([key]) => [key, String(data.get(key) ?? '').trim() || null]))
    mutation.mutate({
      ...values,
      concertId: selected || null,
      isStanding: data.has('isStanding'),
      ...(jobId ? { keepPhoto: data.has('keepPhoto') } : {}),
      ticketStatus: data.get('ticketStatus'),
      isFavorite: data.has('isFavorite'),
      notes: String(data.get('notes') ?? '').trim() || null,
    })
  }
  if (jobId && concerts.isPending) return <DataState loading />
  return (
    <form className="detail-panel admin-editor" onSubmit={submit}>
      <h2>{initial.id ? '編輯票券' : jobId ? '確認辨識結果' : '手動新增票券'}</h2>
      {jobId && <p>確認後會以活動名稱加入我的行程。同場票券會自動歸在一起。</p>}
      <label className="form-field">
        關聯公開場次（切換會更新活動資料）
        <select value={selected} onChange={(e) => choose(e.target.value)}>
          <option value="">只加入我的行程</option>
          {ranked.map((c) => (
            <option key={c.concertId} value={c.concertId}>
              {c.score ? '可能符合 · ' : ''}
              {c.isDemo ? 'DEMO ' : ''}
              {c.eventDate} {c.city} {c.eventName}
            </option>
          ))}
        </select>
      </label>
      <div className="admin-form">
        {fields.map(([key, label, type]) => (
          <label
            className="form-field"
            key={
              key +
              ([
                'eventName',
                'artistName',
                'eventDate',
                'city',
                'venueName',
                'countryCode',
                'eventTimeZone',
              ].includes(key)
                ? selected
                : '')
            }
          >
            {label}
            {job && <small>{job.result?.fieldConfidence[key] || '未辨識'}</small>}
            <input
              name={key}
              type={type}
              defaultValue={ticket?.[key] ?? ''}
              required={key === 'eventName' || key === 'artistName'}
              maxLength={key === 'countryCode' ? 2 : key === 'currency' ? 3 : 200}
            />
          </label>
        ))}
        <label className="form-field">
          票券狀態
          <select name="ticketStatus" defaultValue={ticket?.ticketStatus ?? 'PURCHASED'}>
            {Object.entries(statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field check-field">
          <input type="checkbox" name="isFavorite" defaultChecked={ticket?.isFavorite} />
          收藏
        </label>
        <label>
          <input type="checkbox" name="isStanding" defaultChecked={ticket.isStanding} /> 站席
        </label>
        {jobId && (
          <label>
            <input type="checkbox" name="keepPhoto" /> 保留上傳的私人照片
          </label>
        )}
        <label className="form-field span-all">
          備註
          <textarea name="notes" maxLength={2000} defaultValue={ticket?.notes ?? ''} />
        </label>
      </div>
      {mutation.error && (
        <p className="form-error" role="alert">
          {mutation.error.message}
        </p>
      )}
      <div className="editor-actions">
        <Button disabled={mutation.isPending} type="submit">
          {jobId ? '確認新增票券' : '儲存'}
        </Button>
        <Button variant="outline" type="button" onClick={close}>
          取消
        </Button>
      </div>
    </form>
  )
}

function Review({ id, csrf }: { id: string; csrf: string }) {
  const url = '/wallet/ocr/jobs/' + id
  const job = useQuery({
    queryKey: ['review', id],
    gcTime: 0,
    queryFn: () => api<Job>(url),
    refetchInterval: (q) => (['PENDING', 'PROCESSING'].includes(q.state.data?.status || '') ? 1500 : false),
  })
  const cancel = useMutation({
    mutationFn: () => api(url + '/cancel', { method: 'POST', headers: { 'x-csrf-token': csrf } }),
    onSuccess: () => location.assign('/wallet'),
  })
  const retry = useMutation({
    mutationFn: () => api(url + '/retry', { method: 'POST', headers: { 'x-csrf-token': csrf } }),
    onSuccess: () => job.refetch(),
  })
  if (!job.data) return <DataState loading={job.isPending} error={job.error} />
  const { status, result, ticket, errorCode } = job.data
  if (ticket) return <Link href={'/wallet/' + ticket.id}>查看已確認票券</Link>
  if (['EXPIRED', 'CANCELLED'].includes(status)) return <Link href="/wallet/scan">任務已結束，重新掃描</Link>
  const messages: Record<string, string> = {
    NO_TEXT: '未讀到文字。請確認票面已對焦且光線均勻，再重新拍攝，或在下方手動填寫。',
    NO_FIELDS: '已讀到文字，但無法帶入票券欄位。請在下方手動填寫，或重新裁切並保留活動、日期與座位。',
    TIMEOUT: '辨識逾時。可重新掃描票券，或改用手動新增。',
    OCR_FAILED: '辨識處理失敗。請重試辨識、重新掃描，或改用手動新增。',
  }
  const issue = (status === 'NEEDS_REVIEW' || status === 'FAILED') && errorCode ? messages[errorCode] : undefined
  return (
    <div className="stack">
      <p role="status">
        {issue ?? (status === 'NEEDS_REVIEW'
          ? '辨識完成 · ' + result?.parserType + ' · 請逐欄核對，標記僅供參考'
          : status === 'FAILED'
            ? '辨識失敗。可重新掃描票券，或改用手動新增。'
            : status === 'PROCESSING'
              ? '正在辨識…'
              : '排隊中…')}
      </p>
      {(issue || status === 'FAILED') && (
        <div className="editor-actions">
          {status === 'FAILED' && job.data.attempts < job.data.maxAttempts && (
            <Button disabled={retry.isPending} onClick={() => retry.mutate()}>重試辨識</Button>
          )}
          <Button variant="outline" asChild><Link href="/wallet/scan">重新掃描</Link></Button>
          {status === 'FAILED' && <Button variant="outline" asChild><Link href="/wallet/new">手動新增票券</Link></Button>}
        </div>
      )}
      {retry.error && <p role="alert">{retry.error.message}</p>}
      <small>清晰私人預覽，僅本人可查看。</small>
      <PrivatePreview url={'ocr/jobs/' + id + '/preview'} />
      <Button variant="outline" onClick={() => cancel.mutate()}>
        取消並刪除暫存照片
      </Button>
      {cancel.error && <p role="alert">{cancel.error.message}</p>}
      {result && <Editor initial={result.parsedFields} csrf={csrf} jobId={id} job={job.data} />}
    </div>
  )
}
function Card({ t }: { t: Ticket }) {
  return (
    <Link className="detail-panel wallet-ticket" href={'/wallet/' + t.id}>
      <small>
        {t.isFavorite ? '♥ ' : ''}
        {statuses[t.ticketStatus]} · {t.eventDate || '日期未定'}
      </small>
      <h2>
        <LanguageText text={t.eventName} />
      </h2>
      <strong>
        <LanguageText text={t.artistName} />
      </strong>
      <p>
        <CountryFlag code={t.countryCode} /> {[t.city, t.venueName].filter(Boolean).join(' · ') || '地點未定'}
      </p>
      <p>
        {[t.section, t.floor, t.row && t.row + ' 排', t.seat && t.seat + ' 號', t.isStanding && '站席']
          .filter(Boolean)
          .join(' · ') || '座位未填寫'}
      </p>
      <strong>{t.ticketPrice ? t.currency + ' ' + t.ticketPrice : '票價未填寫'}</strong>
      <small>私人紀念收藏 · 不可作為入場憑證</small>
    </Link>
  )
}
function Detail({ id, edit, csrf }: { id: string; edit: boolean; csrf: string }) {
  const url = '/wallet/tickets/' + id
  const ticket = useQuery({ queryKey: ['ticket', id], gcTime: 0, queryFn: () => api<Ticket>(url) })
  const photos = useQuery({
    queryKey: ['photos', id],
    gcTime: 0,
    queryFn: () => api<{ id: string }[]>(url + '/attachments'),
  })
  const change = useMutation({
    mutationFn: async (value: string | File) => {
      if (typeof value === 'string') {
        if (!confirm('確定刪除？')) return
        await api(value, { method: 'DELETE', headers: { 'x-csrf-token': csrf } })
        if (value === url) return location.assign('/wallet')
      } else await upload(url + '/attachments', csrf, value)
      await photos.refetch()
    },
  })
  const t = ticket.data
  if (!t) return <DataState loading={ticket.isPending} error={ticket.error} />
  if (edit) return <Editor initial={t} csrf={csrf} />
  return (
    <div className="stack">
      <Card t={t} />
      <p>
        {t.eventStartAt
          ? new Date(t.eventStartAt).toLocaleString('zh-TW', { timeZone: t.eventTimeZone || 'UTC' })
          : t.eventLocalTime}{' '}
        {t.eventTimeZone}
      </p>
      <p>
        {[t.ticketPlatform, t.ticketType, t.ticketIssuer, t.admissionNumber, t.notes].filter(Boolean).join(' · ')}
      </p>
      <div className="editor-actions">
        {t.userConcertId && <Link className="text-link" href={'/wallet/events/' + t.userConcertId}>查看這場演唱會</Link>}
        <Link className="wallet-action" href={'/wallet/' + id + '/edit'}>
          編輯
        </Link>
        <Button variant="danger" onClick={() => change.mutate(url)}>
          刪除票券
        </Button>
      </div>
      <label className="form-field">
        新增私人照片
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) change.mutate(file)
          }}
        />
      </label>
      {photos.data?.map((photo) => (
        <details key={photo.id}>
          <summary>查看私人照片（可能包含入場資訊）</summary>
          <PrivatePreview url={'attachments/' + photo.id} />
          <Button variant="danger" onClick={() => change.mutate('/wallet/attachments/' + photo.id)}>
            刪除照片
          </Button>
        </details>
      ))}
      {change.error && <p role="alert">{change.error.message}</p>}
    </div>
  )
}
function EventDetail({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ['wallet', 'event', id],
    gcTime: 0,
    queryFn: () => api<Pick<Ticket, 'eventName' | 'artistName' | 'eventDate' | 'eventLocalTime' | 'venueName' | 'city'> &
      { tickets: Ticket[] }>('/wallet/events/' + id),
  })
  const event = query.data
  if (!event) return <DataState loading={query.isPending} error={query.error} />
  return (
    <>
      <PageTitle title={event.eventName}>
        {[event.artistName, event.eventDate || '日期未定', event.eventLocalTime, event.city, event.venueName]
          .filter(Boolean).join(' · ')}
      </PageTitle>
      <section className="wallet-grid" aria-label="這場演唱會的票券">
        {event.tickets.map((ticket) => <Card key={ticket.id} t={ticket} />)}
      </section>
    </>
  )
}
function Schedule({ tickets }: { tickets: Ticket[] }) {
  const [month, set] = useState(todayDate().slice(0, 7))
  const groups = new Map<string, Ticket[]>()
  for (const t of tickets) {
    if (!['PURCHASED', 'ATTENDED'].includes(t.ticketStatus)) continue
    const k =
      t.userConcertId || t.concertId || JSON.stringify([t.eventDate, t.artistName, t.eventName, t.venueName, t.city, t.eventStartAt])
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const events = Array.from(groups.values()).map(([first, ...rest]) => {
    const ticket = first!
    return {
      id: ticket.userConcertId ?? ticket.id,
      href: ticket.userConcertId ? '/wallet/events/' + ticket.userConcertId : '/wallet/' + ticket.id,
      title: ticket.userConcert?.eventName ?? ticket.eventName,
      date: (ticket.userConcert?.eventDate ?? ticket.eventDate)?.slice(0, 10),
      countryCode: ticket.userConcert?.countryCode ?? ticket.countryCode,
      count: 1 + rest.length,
    }
  })
  const undated = events.filter((event) => !event.date)
  return (
    <section>
      <MonthJump month={month} onJump={set} />
      <div className="wallet-month">
        {'日一二三四五六'.split('').map((d) => (
          <strong key={d}>{d}</strong>
        ))}
        {monthDays(month).map((d, i) => (
          <span key={i}>
            {d?.day}
            {d &&
              events.filter((event) => event.date === d.date).map((event) => (
                <Link key={event.id} href={event.href}>
                  <CountryFlag code={event.countryCode} /> <LanguageText text={event.title} /> ×{event.count}
                </Link>
              ))}
          </span>
        ))}
      </div>
      {undated.length > 0 && (
        <section className="stack">
          <h2>日期未定</h2>
          {undated.map((event) => (
            <Link key={event.id} href={event.href}><LanguageText text={event.title} /> ×{event.count}</Link>
          ))}
        </section>
      )}
    </section>
  )
}
type Stats = {
  total: number
  upcoming: number
  attended: number
  spending: Record<string, string>
  artists: Record<string, number>
  countries: Record<string, number>
}
function Home() {
  const [mode, view] = useState('卡片')
  const [filters, set] = useState<Record<string, string>>({})
  const [page, go] = useState(1)
  const stats = useQuery({
    queryKey: ['wallet', 'stats'],
    gcTime: 0,
    queryFn: () => api<Stats>('/wallet/statistics'),
  })
  const jobs = useQuery({
    queryKey: ['wallet', 'jobs'],
    gcTime: 0,
    queryFn: () => api<{ id: string; status: string }[]>('/wallet/ocr/jobs'),
  })
  const list = useQuery({
    queryKey: ['wallet', 'list'],
    gcTime: 0,
    queryFn: async () => {
      const all: Ticket[] = []
      for (let i = 1; ; i++) {
        const result = await api<Page>('/wallet/tickets?limit=50&page=' + i)
        all.push(...result.items)
        if (!result.items.length || all.length >= result.total) return all
      }
    },
  })
  const rows = list.data ?? []
  const options = {
    year: '年度',
    artistName: '藝人',
    countryCode: '國家',
    eventType: '活動類型',
    ticketPlatform: '售票平台',
    ticketStatus: '票券狀態',
  }
  const value = (t: Ticket, k: string) =>
    k === 'year' ? t.eventDate?.slice(0, 4) : String(Reflect.get(t, k) ?? '')
  const filter = (k: string, v: string) => {
    go(1)
    set({ ...filters, [k]: v })
  }
  const visible = rows.filter((t) =>
    Object.entries(filters).every(([k, v]) => {
      if (!v) return true
      if (k === 'q')
        return [t.artistName, t.eventName, t.city, t.venueName].join(' ').toLowerCase().includes(v.toLowerCase())
      if (k === 'tab')
        return v === '最愛'
          ? t.isFavorite
          : v === '即將參加'
            ? t.ticketStatus === 'PURCHASED' &&
              t.eventDate &&
              t.eventDate >= new Date().toLocaleDateString('sv-SE', { timeZone: t.eventTimeZone || 'Asia/Taipei' })
            : v === '歷史'
              ? t.eventDate && t.eventDate < todayDate()
              : statuses[t.ticketStatus] === v
      return value(t, k) === v
    }),
  )
  const s = stats.data
  return (
    <>
      <PageTitle title="我的票夾">收藏每一次相見。紀念票券無法代替正本入場。</PageTitle>
      <div className="editor-actions">
        <Link className="wallet-action" href="/wallet/scan">
          掃描票券
        </Link>
        <Link className="text-link" href="/wallet/new">
          ＋ 手動新增票券
        </Link>
      </div>
      {jobs.data?.map((j, i) => (
        <Link key={j.id} href={'/wallet/import/' + j.id}>
          繼續辨識任務 {i + 1} →
        </Link>
      ))}
      {s && (
        <section className="detail-panel wallet-stats">
          <strong>收藏 {s.total} 張</strong>
          <strong>即將參加 {s.upcoming} 場</strong>
          <strong>已參加 {s.attended} 場</strong>
          <div>
            年度支出{' '}
            {Object.entries(s.spending).map(([k, v]) => (
              <span key={k}>
                {' '}
                {k} {v}{' '}
              </span>
            ))}
          </div>
          <details>
            <summary>藝人與國家統計</summary>
            {[s.artists, s.countries].map((o, i) => (
              <p key={i}>
                {Object.entries(o)
                  .map(([k, v]) => k + ' ' + v + ' 張')
                  .join(' · ')}
              </p>
            ))}
          </details>
        </section>
      )}
      <div className="editor-actions">
        {['卡片', '列表', '我的行程'].map((m) => (
          <Button key={m} variant={mode === m ? 'default' : 'outline'} onClick={() => view(m)}>
            {m}
          </Button>
        ))}
      </div>
      {mode === '我的行程' ? (
        <Schedule tickets={rows} />
      ) : (
        <>
          <SearchBox label="搜尋活動、藝人、城市或場館" value={filters.q || ''} onChange={(v) => filter('q', v)} />
          <div className="editor-actions">
            {['', '即將參加', '歷史', '已參加', '已退票', '最愛'].map((v) => (
              <Button
                key={v}
                variant={(filters.tab || '') === v ? 'default' : 'outline'}
                onClick={() => filter('tab', v)}
              >
                {v || '全部票券'}
              </Button>
            ))}
          </div>
          <details>
            <summary>更多篩選</summary>
            <div className="admin-form">
              {Object.entries(options).map(([k, label]) => (
                <label key={k} className="form-field">
                  {label}
                  <select value={filters[k] || ''} onChange={(e) => filter(k, e.target.value)}>
                    <option value="">全部</option>
                    {[...new Set(rows.map((t) => value(t, k)))].map(
                      (v) =>
                        v && (
                          <option key={v} value={v}>
                            {statuses[v] || v}
                          </option>
                        ),
                    )}
                  </select>
                </label>
              ))}
            </div>
          </details>
          <div className={mode === '卡片' ? 'wallet-grid' : 'wallet-list'}>
            {visible.slice((page - 1) * 12, page * 12).map((t) => (
              <Card key={t.id} t={t} />
            ))}
          </div>
          {!visible.length && <DataState loading={list.isPending} error={list.error} empty="目前沒有符合的票券" />}
          <Pagination page={page} total={visible.length} limit={12} go={go} />
        </>
      )}
    </>
  )
}
export function Wallet({ path }: { path: string[] }) {
  const session = useQuery({
    queryKey: ['wallet-session'],
    gcTime: 0,
    staleTime: 0,
    retry: false,
    queryFn: () => api<SessionInfo>('/auth/me'),
  })
  if (session.error instanceof ApiError && session.error.status === 401)
    return <Login member onLogin={() => location.reload()} />
  if (!session.data) return <DataState loading={session.isPending} error={session.error} />
  const csrf = session.data.csrfToken
  const [id, sub] = path
  return (
    <div className="container interior stack wallet tabular-nums">
      <div className="editor-actions">
        {id && (
          <Link className="text-link" href="/wallet">
            ← 我的票夾
          </Link>
        )}
        <Button
          variant="outline"
          onClick={async () => {
            await api('/auth/logout', { method: 'POST', headers: { 'x-csrf-token': csrf } })
            location.replace('/wallet')
          }}
        >
          登出
        </Button>
      </div>
      {!id ? (
        <Home />
      ) : id === 'scan' ? (
        <Scan csrf={csrf} />
      ) : id === 'new' ? (
        <Editor initial={{}} csrf={csrf} />
      ) : id === 'import' && sub ? (
        <Review id={sub} csrf={csrf} />
      ) : id === 'events' && sub ? (
        <EventDetail id={sub} />
      ) : (
        <Detail id={id} edit={sub === 'edit'} csrf={csrf} />
      )}
    </div>
  )
}
