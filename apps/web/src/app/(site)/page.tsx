import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { artist } from '@uaena/shared'
import { Home } from '../../views/home'
import { publicList } from '../../lib/public-data'
import { readHome } from '../../lib/read-queries'
import { pageMetadata, siteDescription } from '../../lib/seo'

export function generateMetadata() {
  return pageMetadata({ title: `與 ${artist.name} 一起發光`, description: siteDescription, path: '/' })
}

export default async function HomePage() {
  const client = new QueryClient()
  await client.fetchQuery(readHome(publicList))
  return <HydrationBoundary state={dehydrate(client)}><Home now={Date.now()} /></HydrationBoundary>
}
