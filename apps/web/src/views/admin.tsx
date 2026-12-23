'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ClipboardList, LockKeyhole, LogOut, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import Link from 'next/link'
import { publicationLabels, type Page, type SessionInfo } from '@uaena/shared'
import { adminSchemas, isAdminResource, type AdminResource } from '@uaena/validation'
import { ApiError, api } from '../lib/api'
import { formatTime } from '../lib/time'
import { Badge, DataState, PageTitle, Pagination } from '../components/common'
import { Brand, ThemeToggle } from '../components/layout'
import { Button } from '../components/ui/button'
import { AdminMediaPage } from './admin-media'
import { adminConfig } from './admin-fields'

type Row = { id: string; [key: string]: unknown }
type Field = (typeof adminConfig)[AdminResource]['fields'][number]
type Value = string | boolean | number | null
const itemLabel = (item: Row) => String(item.title ?? item.name ?? item.korean ?? item.id)
const timeLabel = (value: unknown) => typeof value === 'string' ? formatTime(value) : '—'
const errorText = (error: Error | null) => error && <p role="alert" className="form-error">{error.message}</p>

export function Login({ onLogin, member }: { member?:boolean; onLogin: (session: SessionInfo) => void }) {
  const mutation = useMutation({ mutationFn: (body: object) => api<SessionInfo>('/auth/login', { method: 'POST', body: JSON.stringify(body) }), onSuccess: onLogin })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    mutation.mutate({ email: values.get('email'), password: values.get('password') })
  }
  return <div className="admin-login">
    <div className="detail-panel login-panel">
      <span className="feature-icon"><LockKeyhole size={23} /></span>
      <PageTitle title={member?"會員登入":"管理員登入"}>{member?"登入後返回私人票夾。":"使用本機初始化的帳號登入 UAENA HUB。"}</PageTitle>
      <form onSubmit={submit} className="stack">
        <label className="form-field">電子郵件<input name="email" type="email" autoComplete="username" required /></label>
        <label className="form-field">密碼<input name="password" type="password" autoComplete="current-password" required /></label>
        {errorText(mutation.error)}
        <Button type="submit" disabled={mutation.isPending}>登入 <ArrowRight size={17} /></Button>
      </form>
    </div>
  </div>
}

function ReferenceInput({ field, value, change }: { field: Field; value: Value; change: (value: Value) => void }) {
  const [page, setPage] = useState(1)
  const result = useQuery({
    queryKey: ['admin', field.reference, 'options', page],
    queryFn: ({ signal }) => api<Page<Row>>(`/admin/${field.reference}?limit=50&page=${page}`, { signal })
  })
  const match = result.data?.items.some(item => item.id === value)
  return <div className="reference-input">
    <select id={field.key} required={field.required} value={String(value ?? '')} onChange={e => change(e.target.value || null)}>
      <option value="">{result.isPending ? '載入選項…' : '請選擇'}</option>
      {!match && value && <option value={String(value)}>{String(value)}</option>}
      {result.data?.items.map(item => <option value={item.id} key={item.id}>{itemLabel(item)}</option>)}
    </select>
    {result.data && result.data.total > 50 && <Pagination page={page} total={result.data.total} limit={50} go={setPage} />}
    {result.error && <small role="alert">{result.error.message}</small>}
  </div>
}
function FieldInput({ field, value, change }: { field: Field; value: Value; change: (value: Value) => void }) {
  if (field.reference) return <ReferenceInput field={field} value={value} change={change} />
  if (field.kind === 'long') return <textarea id={field.key} required={field.required} rows={field.key === 'body' ? 7 : 3} value={String(value ?? '')} onChange={e => change(e.target.value)} />
  if (field.kind === 'boolean') return <input id={field.key} type="checkbox" checked={Boolean(value)} onChange={e => change(e.target.checked)} />
  if (field.kind === 'tri' || field.kind === 'select') {
    const options = field.kind === 'tri' ? { '': '尚未公布', true: '是', false: '否' } : field.options ?? {}
    return <select id={field.key} value={String(value ?? '')} onChange={e => change(field.kind === 'tri' ? e.target.value === '' ? null : e.target.value === 'true' : e.target.value)}>
      {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  }
  const type = field.kind === 'utc' ? 'datetime-local' : field.kind ?? 'text'
  const language = field.key === 'korean' || field.key === 'koreanTitle' ? 'ko' : field.key === 'romanization' ? 'ko-Latn' : undefined
  return <input id={field.key} lang={language} type={type} required={field.required} min={type === 'number' ? 0 : undefined}
    step={type === 'datetime-local' ? '0.001' : type === 'number' ? '1' : undefined}
    value={field.kind === 'utc' && typeof value === 'string' ? value.replace(/Z$/, '') : String(value ?? '')} onChange={e => {
      const entered = e.target.value
      if (!entered) change(field.required ? '' : null)
      else if (type === 'number') change(Number(entered))
      else if (field.kind === 'utc') change(new Date(`${entered}Z`).toISOString())
      else change(entered)
    }} />
}

function Editor({ resource, item, csrf, close }: { resource: AdminResource; item: Row | null; csrf: string; close: () => void }) {
  const client = useQueryClient()
  const config = adminConfig[resource]
  const [form, setForm] = useState<Record<string, Value>>(() => Object.fromEntries(config.fields.map(field => {
    const fallback = field.initial ?? (field.kind === 'boolean' ? false : field.required ? '' : null)
    return [field.key, item ? (item[field.key] ?? null) as Value : fallback]
  })))
  const url = `/admin/${resource}${item ? `/${item.id}` : ''}`
  const headers = { 'x-csrf-token': csrf }
  const mutation = useMutation({
    mutationFn: async (action: 'save' | 'delete') => {
      if (action === 'delete') return api<void>(url, { method: 'DELETE', headers })
      const parsed = adminSchemas[resource].safeParse(form)
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map(issue => {
          const label = config.fields.find(field => field.key === issue.path[0])?.label ?? config.label
          return `${label} ${issue.message}`
        }).join('；'))
      }
      return api<Row>(url, { method: item ? 'PUT' : 'POST', body: JSON.stringify(parsed.data), headers })
    },
    onSuccess: async () => {
      await client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'session' })
      close()
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 401) void client.invalidateQueries({ queryKey: ['session'] })
    }
  })
  return <form className="detail-panel admin-editor" onSubmit={event => { event.preventDefault(); mutation.mutate('save') }}>
    <h2>{item ? '編輯' : '新增'}{config.label}</h2>
    <div className="admin-form">
      {config.fields.map(field => <div key={field.key} className={`form-field ${field.kind === 'long' ? 'span-all' : ''} ${field.kind === 'boolean' ? 'check-field' : ''}`}>
        <label htmlFor={field.key}>{field.label}{field.required && <span aria-hidden> *</span>}</label>
        <FieldInput field={field} value={form[field.key] ?? null} change={value => setForm(previous => ({ ...previous, [field.key]: value }))} />
        {field.hint && <small>{field.hint}</small>}
      </div>)}
    </div>
    {errorText(mutation.error)}
    <div className="editor-actions">
      <Button type="submit" disabled={mutation.isPending}>儲存</Button>
      <Button type="button" variant="outline" onClick={close}>取消</Button>
      {item && <Button type="button" variant="danger" disabled={mutation.isPending} onClick={() => {
        if (window.confirm(`確定刪除「${itemLabel(item)}」？從屬資料可能一併刪除。`)) mutation.mutate('delete')
      }}><Trash2 size={16} />刪除</Button>}
    </div>
  </form>
}
function AdminResourcePage({ resource, csrf }: { resource: AdminResource; csrf: string }) {
  const [page, go] = useState(1)
  const [editor, setEditor] = useState<Row | null | undefined>(undefined)
  const result = useQuery({
    queryKey: ['admin', resource, page],
    queryFn: ({ signal }) => api<Page<Row>>(`/admin/${resource}?page=${page}`, { signal })
  })
  return <>
    <div className="section-heading"><PageTitle title={adminConfig[resource].label} /><Button onClick={() => setEditor(null)}><Plus size={18} />新增</Button></div>
    {editor !== undefined && <Editor key={editor?.id ?? 'new'} resource={resource} item={editor} csrf={csrf} close={() => setEditor(undefined)} />}
    {result.data?.items.length
      ? <div className="admin-rows">{result.data.items.map(item => <div key={item.id}>
        <span><strong>{itemLabel(item)}</strong><small>{timeLabel(item.updatedAt)}</small></span>
        {typeof item.status === 'string' && <Badge>{publicationLabels[item.status as keyof typeof publicationLabels] ?? item.status}</Badge>}
        <Button variant="outline" onClick={() => setEditor(item)}>編輯</Button>
      </div>)}</div>
      : <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} empty="尚無資料，可以新增第一筆" />}
    {result.data && <Pagination page={page} limit={result.data.limit} total={result.data.total} go={go} />}
  </>
}

function AuditPage() {
  const [page, go] = useState(1)
  type Audit = { id: string; user: { email: string } | null; action: string; resource: string; recordId: string | null; createdAt: string }
  const result = useQuery({
    queryKey: ['admin', 'audit', page], queryFn: ({ signal }) => api<Page<Audit>>(`/admin/audit?page=${page}`, { signal })
  })
  return <><PageTitle title="操作紀錄" />
    {result.data?.items.length ? <div className="admin-rows">{result.data.items.map(item => <div key={item.id}><span>
      <strong>{({ CREATE: '新增', UPDATE: '更新', DELETE: '刪除', LOGIN: '登入', LOGOUT: '登出' } as Record<string, string>)[item.action] ?? item.action} · {isAdminResource(item.resource) ? adminConfig[item.resource].label : '工作階段'}</strong><small>{item.user?.email ?? '—'} · {formatTime(item.createdAt)}</small>
    </span>{item.recordId && <code>{item.recordId}</code>}</div>)}</div> : <DataState loading={result.isPending} error={result.error} retry={() => void result.refetch()} />}
    {result.data && <Pagination page={page} total={result.data.total} limit={result.data.limit} go={go} />}
  </>
}

export function Admin({ section = 'news' }: { section?: string }) {
  const client = useQueryClient()
  const session = useQuery({
    queryKey: ['session'], retry: false,
    queryFn: async ({ signal }) => {
      try { return await api<SessionInfo>('/auth/me', { signal }) }
      catch (error) { if (error instanceof ApiError && error.status === 401) return null; throw error }
    }
  })
  const logout = useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST', headers: { 'x-csrf-token': session.data?.csrfToken ?? '' } }),
    onSuccess: () => {
      client.removeQueries({ queryKey: ['admin'] })
      client.setQueryData(['session'], null)
    }
  })
  return <div className="admin-layout">
    <header className="site-header"><div className="container header-content"><Brand /><div className="admin-header-actions"><Link href="/">公開網站</Link><ThemeToggle />
      {session.data && <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}><LogOut size={16} />登出</Button>}</div>
    </div></header>
    {errorText(logout.error)}
    {session.isPending || session.error ? <div className="container interior"><DataState loading={session.isPending} error={session.error} retry={() => void session.refetch()} /></div>
      : session.data && session.data.user.role !== 'ADMIN' ? <DataState empty="此功能需要管理員權限" /> : session.data ? <div className="container admin-grid"><aside className="admin-nav"><h2><ClipboardList size={20} />內容管理</h2><nav aria-label="管理功能">
        {Object.entries(adminConfig).map(([key, config]) => <Link prefetch={false} key={key} href={`/admin/${key}`} className={key === section ? 'active' : undefined} aria-current={key === section ? 'page' : undefined}>{config.label}</Link>)}
        <Link prefetch={false} href="/admin/media" className={section === 'media' ? 'active' : undefined} aria-current={section === 'media' ? 'page' : undefined}>媒體素材</Link>
        <Link prefetch={false} href="/admin/audit" className={section === 'audit' ? 'active' : undefined} aria-current={section === 'audit' ? 'page' : undefined}>操作紀錄</Link></nav></aside>
        <main className="admin-main">{section === 'audit' ? <AuditPage /> : section === 'media' ? <AdminMediaPage csrf={session.data.csrfToken} /> : isAdminResource(section) ? <AdminResourcePage resource={section} key={section} csrf={session.data.csrfToken} /> : <DataState empty="找不到這個管理功能" />}</main>
      </div> : <Login onLogin={loggedIn => {
        client.setQueryData(['session'], loggedIn)
        const next = new URLSearchParams(window.location.search).get('next')
        if (next && (next === '/wallet' || next.startsWith('/wallet/'))) window.location.assign(next)
      }} />}
  </div>
}
