import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { artist } from '@uaena/shared'
import { NewsList } from '../../../views/content'
import { publicList } from '../../../lib/public-data'
import { newsQuery, searchParams, type Search } from '../../../lib/read-queries'
import { listMetadata } from '../../../lib/seo'

type Props = { searchParams: Promise<Search> }

export async function generateMetadata(props: Props) {
  return listMetadata('最新消息', `追蹤 ${artist.name} 的官方公告、音樂與活動消息。`, '/news', await props.searchParams)
}

export default async function NewsPage(props: Props) {
  const client = new QueryClient()
  await client.prefetchQuery(newsQuery(publicList, searchParams(await props.searchParams)))
  return <HydrationBoundary state={dehydrate(client)}><NewsList /></HydrationBoundary>
}
