import { categories } from '@uaena/shared'
import { getNews } from '../../../../../lib/public-data'
import { shareImage } from '../../../../../lib/share-image'
import { formatDate } from '../../../../../lib/time'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const item = await getNews((await params).slug)
  if (!item) return new Response(null, { status: 404 })
  return shareImage({
    title: item.title, label: item.isDemo ? 'DEMO · 新聞示範' : categories[item.category],
    date: item.publishedAt ? formatDate(item.publishedAt, 'Asia/Taipei') : undefined, detail: item.summary,
  })
}
