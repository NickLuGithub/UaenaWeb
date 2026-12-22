'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageOff, Upload } from 'lucide-react'
import { useDeferredValue, useState, type FormEvent } from 'react'
import {
  mediaCategories, mediaReviews, mediaSlotCategories, mediaSources,
  type AdminMedia, type HeroCrop, type MediaFields, type MediaTarget, type Page,
} from '@uaena/shared'
import { Badge, DataState, LocalTime, PageTitle, Pagination } from '../components/common'
import { Button } from '../components/ui/button'
import { api, params, readApi } from '../lib/api'

const base = '/admin/media'
const defaultCrop: HeroCrop = { desktopX: 50, desktopY: 50, mobileX: 50, mobileY: 50 }
const placements = { news: '新聞', concerts: '演唱會', albums: '專輯' } as const
type Placement = keyof typeof placements
const inputFields = [
  { name: 'altText', label: '替代文字', max: 260 },
  { name: 'sourceUrl', label: '素材來源網址', max: 2000, url: true },
  { name: 'photographer', label: '攝影者', max: 500 },
  { name: 'rightsHolder', label: '權利人／授權者', max: 500 },
  { name: 'licenseType', label: '授權類型', max: 500 },
  { name: 'licenseUrl', label: '授權證明連結', max: 2000, url: true },
  { name: 'attribution', label: '公開署名', max: 500 },
] as const

function Preview({ asset, position }: { asset: AdminMedia; position?: string }) {
  const [failed, setFailed] = useState(false)
  return <div className="admin-media-preview">
    {failed ? <div className="placeholder"><ImageOff size={24} />無法載入預覽</div>
      : <img src={`/api/v1${base}/${asset.id}/image`} alt={asset.altText || asset.fileName} loading="lazy"
        width={asset.width} height={asset.height} style={position ? { objectPosition: position } : undefined}
        onError={() => setFailed(true)} />}
  </div>
}

const placementPath = (assetId: string, slot: Placement, targetId: string) => `${base}/${assetId}/usage/${slot}/${targetId}`
function TargetPicker({ asset, slots, place, pending }: {
  asset: AdminMedia; slots: Placement[]; place: (slot: Placement, id: string) => void; pending: boolean
}) {
  const [selectedSlot, setSlot] = useState<Placement>(slots[0]!)
  const slot = slots.includes(selectedSlot) ? selectedSlot : slots[0]!
  const [q, setQuery] = useState('')
  const [targetId, setTargetId] = useState('')
  const search = useDeferredValue(q.trim())
  const targets = useQuery({
    queryKey: ['media-targets', slot, search],
    queryFn: ({ signal }) => readApi<MediaTarget[]>(`/admin/media-targets/${slot}?${params({ q: search })}`, signal),
    enabled: Boolean(slot),
  })
  const options = targets.data?.filter(item => !asset[slot].some(used => used.id === item.id)) ?? []
  const value = options.some(item => item.id === targetId) ? targetId : ''
  return <div className="media-target-picker">
    <label className="form-field">使用位置<select value={slot} onChange={event => { setSlot(event.target.value as Placement); setTargetId('') }}>
      {slots.map(key => <option key={key} value={key}>{placements[key]}</option>)}
    </select></label>
    <label className="form-field">搜尋標題<input type="search" maxLength={100} value={q} onChange={event => setQuery(event.target.value)} /></label>
    <label className="form-field">選擇內容<select value={value} onChange={event => setTargetId(event.target.value)}>
      <option value="">{targets.isPending ? '載入中…' : options.length ? '請選擇' : '無符合的內容'}</option>
      {options.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    <Button type="button" disabled={pending || !value} onClick={() => place(slot, value)}>套用素材</Button>
    {targets.error && <p className="form-error" role="alert">{targets.error.message}</p>}
  </div>
}

function MediaEditor({ asset, csrf }: { asset: AdminMedia; csrf: string }) {
  const client = useQueryClient()
  const [review, setReview] = useState(asset.reviewStatus)
  const [crop, setCrop] = useState(asset.homeHero ?? defaultCrop)
  const [saved, setSaved] = useState('')
  const action = useMutation({
    mutationFn: async ({ path, method, body }: { path: string; method: 'PUT' | 'DELETE'; body?: object }) =>
      api(path, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'x-csrf-token': csrf } }),
    onMutate: () => setSaved(''),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin-media'] }),
        client.invalidateQueries({ queryKey: ['home'] }),
        client.invalidateQueries({ queryKey: ['news'] }),
        client.invalidateQueries({ queryKey: ['songs'] }),
      ])
      setSaved('已儲存')
    },
  })
  const path = `${base}/${asset.id}`
  const approved = asset.reviewStatus === 'APPROVED' && !asset.isAiGenerated
  const slots = (Object.keys(placements) as Placement[]).filter(slot => mediaSlotCategories[slot].some(category => category === asset.category))
  const hasUsage = asset.homeHero || Object.keys(placements).some(slot => asset[slot as Placement].length)
  const canHero = approved && mediaSlotCategories.hero.some(category => category === asset.category)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries([...form].map(([key, value]) => [key, String(value).trim() || null]))
    action.mutate({ path, method: 'PUT', body: {
      ...values, altText: values.altText ?? '', attested: form.has('attested'), isAiGenerated: form.has('isAiGenerated'),
    } })
  }

  return <div className="media-editor">
    <div className="media-editor-heading"><div><h2>{asset.fileName}</h2>
      <p className="muted">{asset.width} × {asset.height} · <LocalTime instant={asset.createdAt} /></p></div>
      <Badge>{mediaReviews[asset.reviewStatus]}</Badge>
    </div>
    <Preview asset={asset} />
    <form className="admin-form media-review-form" onSubmit={save} key={asset.updatedAt}>
      <label className="form-field">分類<select name="category" defaultValue={asset.category}>
        {Object.entries(mediaCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="form-field">來源類型<select name="sourceType" defaultValue={asset.sourceType}>
        {Object.entries(mediaSources).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {inputFields.map(field => <label className="form-field" key={field.name}>{field.label}
        <input name={field.name} type={'url' in field ? 'url' : 'text'} maxLength={field.max} defaultValue={asset[field.name] ?? ''} />
      </label>)}
      <label className="form-field span-all">授權證明<textarea name="licenseEvidence" rows={3} maxLength={5000} defaultValue={asset.licenseEvidence ?? ''} /></label>
      <label className="form-field span-all">授權使用範圍<textarea name="licenseScope" rows={2} maxLength={1500} defaultValue={asset.licenseScope ?? ''} /></label>
      <label className="form-field">審核狀態<select name="reviewStatus" value={review} onChange={event => setReview(event.target.value as MediaFields['reviewStatus'])}>
        {Object.entries(mediaReviews).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="check-field"><input type="checkbox" name="isAiGenerated" defaultChecked={asset.isAiGenerated} />AI 生成或合成素材</label>
      {review === 'APPROVED' && <label className="check-field span-all"><input type="checkbox" name="attested" required />
        我已人工核對來源及授權證明，確認本站有權公開展示並依授權標示署名。
      </label>}
      <Button type="submit" disabled={action.isPending}>儲存審核</Button>
      {asset.reviewedAt && <p className="muted">最後審核 <LocalTime instant={asset.reviewedAt} /></p>}
    </form>
    <section className="media-placements"><h3>使用位置</h3>
      {!hasUsage && <p className="muted">未配置至任何位置</p>}
      {asset.homeHero && <div className="media-placement"><span>首頁主視覺</span>
        <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate({ path: `${path}/hero`, method: 'DELETE' })}>取消主視覺</Button>
      </div>}
      {(Object.keys(placements) as Placement[]).flatMap(slot => asset[slot].map(item =>
        <div className="media-placement" key={`${slot}-${item.id}`}><span>{placements[slot]} · {item.title}</span>
          <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate({ path: placementPath(asset.id, slot, item.id), method: 'DELETE' })}>移除配置</Button>
        </div>))}
      {approved && slots.length > 0 && <TargetPicker asset={asset} slots={slots} pending={action.isPending}
        place={(slot, id) => action.mutate({ path: placementPath(asset.id, slot, id), method: 'PUT' })} />}
    </section>
    {canHero && <section className="media-placements"><h3>首頁主視覺裁切</h3>
      <div className="crop-previews">
        <div><p className="muted">桌面</p><Preview asset={asset} position={`${crop.desktopX}% ${crop.desktopY}%`} /></div>
        <div><p className="muted">手機</p><Preview asset={asset} position={`${crop.mobileX}% ${crop.mobileY}%`} /></div>
      </div>
      <div className="admin-form crop-controls">
        {Object.entries({ desktopX: '桌面水平', desktopY: '桌面垂直', mobileX: '手機水平', mobileY: '手機垂直' }).map(([key, label]) => {
          const value = crop[key as keyof HeroCrop]
          return <label className="form-field" key={key}>{label} · {value}%
            <input type="range" min={0} max={100} value={value} onChange={event => setCrop({ ...crop, [key]: Number(event.target.value) })} />
          </label>
        })}
      </div>
      <Button disabled={action.isPending} onClick={() => action.mutate({ path: `${path}/hero`, method: 'PUT', body: crop })}>
        {asset.homeHero ? '更新主視覺裁切' : '選為首頁主視覺'}
      </Button>
    </section>}
    {action.error && <p className="form-error" role="alert">{action.error.message}</p>}
    {saved && <p className="muted" role="status">{saved}</p>}
  </div>
}

export function AdminMediaPage({ csrf }: { csrf: string }) {
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [selected, select] = useState('')
  const list = useQuery({
    queryKey: ['admin-media', 'list', page],
    queryFn: ({ signal }) => readApi<Page<AdminMedia>>(`${base}?page=${page}&limit=12`, signal),
  })
  const detail = useQuery({
    queryKey: ['admin-media', 'detail', selected], enabled: Boolean(selected),
    queryFn: ({ signal }) => readApi<AdminMedia>(`${base}/${selected}`, signal),
  })
  const upload = useMutation({
    mutationFn: (file: File) => api<AdminMedia>(`${base}?${params({ name: file.name })}`, {
      method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream', 'x-csrf-token': csrf },
    }),
    onSuccess: async item => {
      setPage(1)
      client.setQueryData(['admin-media', 'detail', item.id], item)
      select(item.id)
      await client.invalidateQueries({ queryKey: ['admin-media', 'list'] })
    },
  })
  return <section>
    <PageTitle title="媒體素材">管理圖片授權、審核與公開位置。</PageTitle>
    <form className="media-upload" onSubmit={event => {
      event.preventDefault()
      const form = event.currentTarget
      const file = new FormData(form).get('image')
      if (file instanceof File && file.size > 0) upload.mutate(file, { onSuccess: () => form.reset() })
    }}>
      <label className="form-field">圖片檔案<input type="file" name="image" required accept="image/jpeg,image/png,image/webp" />
        <small>JPEG、PNG、WebP，單檔上限 8 MiB。新素材會先進入待審核。</small>
      </label>
      <Button type="submit" disabled={upload.isPending}><Upload size={16} />{upload.isPending ? '上傳中…' : '上傳圖片'}</Button>
    </form>
    {upload.error && <p className="form-error" role="alert">{upload.error.message}</p>}
    {list.data?.items.length ? <div className="admin-rows media-library">
      {list.data.items.map(item => <div key={item.id}>
        <span><strong>{item.fileName}</strong><small>{mediaCategories[item.category]} · {mediaReviews[item.reviewStatus]}</small></span>
        <Button variant={selected === item.id ? 'default' : 'outline'} aria-pressed={selected === item.id} onClick={() => select(item.id)}>管理素材</Button>
      </div>)}
    </div> : <DataState loading={list.isPending} error={list.error} retry={() => void list.refetch()} empty="尚未上傳任何圖片" />}
    {list.data && <Pagination page={page} total={list.data.total} limit={list.data.limit} go={setPage} />}
    {selected && (detail.data ? <MediaEditor key={selected} asset={detail.data} csrf={csrf} />
      : <DataState loading={detail.isPending} error={detail.error} retry={() => void detail.refetch()} />)}
  </section>
}
