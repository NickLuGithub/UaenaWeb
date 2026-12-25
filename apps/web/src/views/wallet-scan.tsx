import { useEffect, useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Button } from '../components/ui/button'
import { PageTitle } from '../components/common'

export function upload(url: string, csrf: string, file: Blob) {
  return api<{ id: string }>(url, {
    method: 'POST',
    headers: { 'x-csrf-token': csrf, 'content-type': file.type },
    body: file,
  })
}
export function PrivatePreview({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const region = useId()
  const [zoomed, setZoomed] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    const image = new Image()
    image.onload = () => {
      const el = canvas.current
      if (!el) return
      el.width = image.width
      el.height = image.height
      el.getContext('2d')?.drawImage(image, 0, 0)
      setLoadFailed(false)
    }
    image.onerror = () => setLoadFailed(true)
    image.src = '/api/v1/wallet/' + url
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [url])
  return (
    <>
      <Button variant="outline" aria-controls={region} disabled={loadFailed} onClick={() => setZoomed((value) => !value)}>
        {zoomed ? '還原私人預覽' : '放大私人預覽（2 倍）'}
      </Button>
      <div id={region} className="wallet-crop-preview" role="region" aria-label="私人票券照片" data-zoomed={zoomed}
        tabIndex={zoomed && !loadFailed ? 0 : undefined}>
        <canvas ref={canvas} aria-label="私人票券預覽" style={loadFailed ? { display: 'none' } : undefined} />
        {loadFailed && <p role="alert">無法載入私人照片。請確認照片仍在保留期限內。</p>}
      </div>
    </>
  )
}
export function Scan({ csrf }: { csrf: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const selection = useRef(0)
  const [photo, setPhoto] = useState<HTMLImageElement>()
  const [error, setError] = useState('')
  const [rotation, rotate] = useState(0)
  const [crop, setCrop] = useState([0, 0, 0, 0])
  const [zoomed, setZoomed] = useState(false)
  function select(file?: File) {
    if (!file) return
    const current = ++selection.current
    setError('')
    setPhoto(undefined)
    const image = new Image()
    const reader = new FileReader()
    image.onload = () => {
      if (current !== selection.current) return
      if (image.width * image.height > 50000000) return setError('照片過大，請先縮小')
      rotate(0)
      setCrop([0, 0, 0, 0])
      setZoomed(false)
      setPhoto(image)
    }
    image.onerror = () => {
      if (current === selection.current) setError('無法開啟，請改選 JPEG、PNG 或 WebP')
    }
    reader.onload = () => {
      if (current === selection.current) image.src = String(reader.result)
    }
    reader.onerror = () => {
      if (current === selection.current) setError('無法讀取照片')
    }
    reader.readAsDataURL(file)
  }
  useEffect(() => {
    const el = canvas.current
    if (!photo || !el) return
    const scale = Math.min(1, 3200 / Math.max(photo.width, photo.height))
    const w = photo.width * scale,
      h = photo.height * scale
    const [x = 0, y = 0, r = 0, b = 0] = crop.map((v) => v / 100)
    const width = rotation % 2 ? h : w,
      height = rotation % 2 ? w : h
    el.width = width * (1 - x - r)
    el.height = height * (1 - y - b)
    const ctx = el.getContext('2d')!
    ctx.translate(width * (0.5 - x), height * (0.5 - y))
    ctx.rotate((rotation * Math.PI) / 2)
    ctx.drawImage(photo, -w / 2, -h / 2, w, h)
  }, [photo, crop, rotation])
  const job = useMutation({
    mutationFn: async () => {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.current!.toBlob((b) => (b ? resolve(b) : reject(Error('無法轉換圖片'))), 'image/jpeg', 0.94),
      )
      return upload('/wallet/ocr/jobs', csrf, blob)
    },
    onSuccess: (j) => location.assign('/wallet/import/' + j.id),
  })
  return (
    <section className="detail-panel stack">
      <PageTitle title="掃描票券">
        每次一張。請裁掉條碼與個資，保留活動、日期和座位。照片只在本站辨識，預設確認後刪除。
      </PageTitle>
      <div className="editor-actions">
        {[true, false].map((camera) => (
          <label key={String(camera)} className="wallet-action">
            {camera ? (photo ? '重新拍攝' : '相機拍攝') : '從相簿或檔案選取'}
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              disabled={job.isPending}
              capture={camera ? 'environment' : undefined}
              onChange={(e) => {
                select(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        ))}
      </div>
      <small>相機需要裝置支援。若未授權或無法啟動，請改從相簿選取。</small>
      {photo && (
        <>
          <div className="editor-actions">
            <Button variant="outline" aria-controls="wallet-crop-preview" onClick={() => setZoomed((value) => !value)}>
              {zoomed ? '還原裁切預覽' : '放大裁切預覽（2 倍）'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                rotate((rotation + 1) % 4)
                setCrop([0, 0, 0, 0])
              }}
            >
              向右旋轉 90°
            </Button>
          </div>
          <div
            id="wallet-crop-preview"
            className="wallet-crop-preview"
            role="region"
            aria-label="裁切預覽範圍"
            tabIndex={zoomed ? 0 : undefined}
            data-zoomed={zoomed}
          >
            <canvas ref={canvas} aria-label="裁切預覽" />
          </div>
          <div className="admin-form">
            {['左', '上', '右', '下'].map((name, i) => (
              <label className="form-field" key={name}>
                {name}側裁切 {crop[i]}%
                <input
                  type="range"
                  max="48"
                  value={crop[i]}
                  onChange={(e) => setCrop(crop.map((v, j) => (j === i ? Number(e.target.value) : v)))}
                />
              </label>
            ))}
          </div>
          <Button disabled={job.isPending} onClick={() => job.mutate()}>
            {job.isPending ? '上傳中…' : '開始辨識'}
          </Button>
        </>
      )}
      {(error || job.error) && <p role="alert">{error || job.error?.message}</p>}
    </section>
  )
}
