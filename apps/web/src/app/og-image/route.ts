import { artist } from '@uaena/shared'
import { shareImage } from '../../lib/share-image'

export const dynamic = 'force-dynamic'

const titles = new Map([
  ['news', '最新消息'],
  ['concerts', '巡迴演唱會'],
  ['fan-chant', '應援練習'],
])
export function GET(request: Request) {
  const section = new URL(request.url).searchParams.get('section')
  return shareImage({ title: titles.get(section ?? '') ?? `${artist.name} 非官方粉絲基地`, label: 'UAENA HUB' })
}
