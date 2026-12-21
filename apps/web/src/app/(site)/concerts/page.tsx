import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { ConcertList } from '../../../views/concerts'
import { todayDate } from '../../../lib/calendar'
import { publicList } from '../../../lib/public-data'
import { concertOptions, concertQueries, searchParams, type Search } from '../../../lib/read-queries'
import { listMetadata } from '../../../lib/seo'

type Props = { searchParams: Promise<Search> }

export async function generateMetadata(props: Props) {
  return listMetadata('巡迴演唱會', '查詢各站場次、場館當地時間與各階段售票資訊。', '/concerts', await props.searchParams)
}

export default async function ConcertsPage(props: Props) {
  const initialDate = todayDate()
  const queries = concertQueries(publicList, searchParams(await props.searchParams), initialDate)
  const client = new QueryClient()
  const events = queries.view === 'list' ? [client.prefetchQuery(queries.list)]
    : [client.prefetchQuery(queries.calendar), client.prefetchQuery(queries.undated)]
  await Promise.all([client.prefetchQuery(concertOptions(publicList)), ...events])
  return <HydrationBoundary state={dehydrate(client)}><ConcertList initialDate={initialDate} /></HydrationBoundary>
}
