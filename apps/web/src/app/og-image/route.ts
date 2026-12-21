import { artist } from '@uaena/shared'
import { shareImage } from '../../lib/share-image'

export const dynamic = 'force-dynamic'

export function GET() {
  return shareImage({ title: `與 ${artist.name} 一起發光`, label: '巡演資訊 · 最新消息 · 應援練習' })
}
