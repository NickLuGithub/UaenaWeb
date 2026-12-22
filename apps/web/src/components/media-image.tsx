'use client'

import { mediaSources, mediaWidths, type PublicMedia } from '@uaena/shared'
import { useState, type CSSProperties, type ReactNode } from 'react'

type ImageProps = {
  asset?: PublicMedia | null
  fallback?: ReactNode
  className?: string
  sizes?: string
  priority?: boolean
  credit?: boolean
  style?: CSSProperties
}

export function MediaImage({ asset, fallback = null, ...props }: ImageProps) {
  if (!asset || asset.reviewStatus !== 'APPROVED' || asset.isAiGenerated || asset.sourceType === 'UNKNOWN') return fallback
  return <ApprovedImage key={asset.id} asset={asset} fallback={fallback} {...props} />
}

function ApprovedImage({ asset, fallback, className = '', sizes = '100vw', priority, credit = true, style }: Omit<ImageProps, 'asset'> & { asset: PublicMedia }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  if (status === 'error') return fallback
  const base = `/api/v1/media/${asset.id}/image`
  const variants = mediaWidths.filter(width => width < asset.width).map(width => `${base}?w=${width} ${width}w`)
  const photographer = asset.photographer && asset.photographer !== asset.attribution ? `攝影 / ${asset.photographer}` : null
  const source = mediaSources[asset.sourceType]
  return <figure className={`media-figure ${className}`} style={style} data-load={status}>
    <div className="media-frame" aria-busy={status === 'loading'}>
      <img src={base} srcSet={[...variants, `${base} ${asset.width}w`].join(', ')} sizes={sizes}
        alt={asset.altText} width={asset.width} height={asset.height} loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'} decoding="async"
        ref={image => {
          // 圖片可能在 React 完成接管之前已載入。
          if (image?.complete) setStatus(image.naturalWidth > 0 ? 'loaded' : 'error')
        }}
        onLoad={() => setStatus('loaded')} onError={() => setStatus('error')} />
    </div>
    {credit && status === 'loaded' && <figcaption className="media-credit">
      {asset.sourceUrl ? <a href={asset.sourceUrl} target="_blank" rel="noopener noreferrer">{source}</a> : <span>{source}</span>}
      {photographer && <span>{photographer}</span>}{asset.attribution && <span>{asset.attribution}</span>}
    </figcaption>}
  </figure>
}
