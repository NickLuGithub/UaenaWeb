import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { SongList } from '../../../views/content'
import { publicList } from '../../../lib/public-data'
import { albumQuery, searchParams, songQuery, type Search } from '../../../lib/read-queries'
import { listMetadata } from '../../../lib/seo'

type Props = { searchParams: Promise<Search> }

export async function generateMetadata(props: Props) {
  return listMetadata('應援練習', '選一首喜歡的歌，跟著官方影片與應援提示練習。', '/fan-chant', await props.searchParams)
}

export default async function SongsPage(props: Props) {
  const search = searchParams(await props.searchParams)
  const client = new QueryClient()
  await Promise.all([
    client.prefetchQuery(songQuery(publicList, search)),
    client.prefetchQuery(albumQuery(publicList)),
  ])
  return <HydrationBoundary state={dehydrate(client)}><SongList /></HydrationBoundary>
}
