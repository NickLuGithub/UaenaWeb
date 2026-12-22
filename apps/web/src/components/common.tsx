'use client'

import { AlertCircle, ArrowDownRight, ArrowRight, ChevronLeft, ChevronRight, Inbox, Search, Timer } from 'lucide-react'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { LanguageText } from './language-text'
import { Button } from './ui/button'
import { formatDate, formatTime, remaining } from '../lib/time'

export function Badge({ children, kind = '' }: { children: ReactNode; kind?: string }) {
  return <span className={`badge ${kind}`}>{children}</span>
}

export function SectionTitle({ title, link, action = '查看全部', children }: { title: string; link?: string; action?: string; children?: ReactNode }) {
  return <div className="section-heading"><div><h2>{title}</h2>{children}</div>{link && <Link className="text-link" href={link}>{action}<ArrowRight size={16} /></Link>}</div>
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="page-title"><h1><LanguageText text={title} /></h1>{children && <p>{children}</p>}</header>
}

export function DataState({ loading, error, retry, empty }: { loading?: boolean; error?: unknown; retry?: () => void; empty?: string }) {
  if (loading) return <div className="placeholder" role="status"><span className="skeleton" /><span className="skeleton" />載入中…</div>
  if (error) return <div className="placeholder" role="alert"><AlertCircle size={24} /><p>{error instanceof Error ? error.message : '資料暫時無法載入'}</p>{retry && <Button variant="outline" onClick={retry}>重新載入</Button>}</div>
  return <div className="placeholder"><Inbox size={26} /><p>{empty ?? '目前沒有資料'}</p></div>
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="search-box"><Search size={19} aria-hidden /><input aria-label={label} placeholder={label} type="search" value={value} maxLength={100} onChange={e => onChange(e.target.value)} /></label>
}

export function Pagination({ page, total, limit, go }: { page: number; total: number; limit: number; go: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit))
  if (pages === 1 && page === 1) return null
  return <nav aria-label="分頁" className="pagination">
    <Button variant="outline" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={16} />上一頁</Button>
    <span>{page} / {pages}</span>
    <Button variant="outline" disabled={page >= pages} onClick={() => go(page + 1)}>下一頁<ChevronRight size={16} /></Button>
  </nav>
}

export function TimePair({ instant, timeZone }: { instant: string | null; timeZone: string }) {
  if (!instant) return <span className="muted">尚未公布</span>
  return <dl className="time-pair">
    <div><dt>活動所在地 · {timeZone}</dt><dd><time dateTime={instant}>{formatTime(instant, timeZone)}</time></dd></div>
    <div><dt>你的本地時間</dt><dd><LocalTime instant={instant} fallbackZone={timeZone} /></dd></div>
  </dl>
}

function subscribeToClient() { return () => {} }

export function LocalTime({ instant, fallbackZone = 'Asia/Taipei', dateOnly }: {
  instant: string | null; fallbackZone?: string; dateOnly?: boolean
}) {
  const timeZone = useSyncExternalStore<string | undefined>(subscribeToClient, () => undefined, () => fallbackZone)
  const text = (dateOnly ? formatDate : formatTime)(instant, timeZone)
  return instant ? <time dateTime={instant}>{text}</time> : text
}

export function Countdown({ instant, compact = false, initialNow }: { instant: string; compact?: boolean; initialNow?: number }) {
  const [now, setNow] = useState(() => initialNow ?? Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  if (Date.parse(instant) <= now) return <span className="timer-past"><Timer size={16} />已達售票時間</span>
  const units = ['天', '時', '分', '秒']
  return <div className={`countdown ${compact ? 'compact' : ''}`} aria-label="售票倒數">
    {remaining(instant, now).map((value, index) => <span className="countdown-segment" key={units[index]}><strong>{String(value).padStart(2, '0')}</strong><small>{units[index]}</small></span>)}
  </div>
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="text-link back-link" href={to}><ChevronLeft size={17} />{children}</Link>
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowDownRight className="external-icon" size={16} /></a>
}
