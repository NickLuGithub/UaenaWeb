import webPackage from '../../../package.json'
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { artist } from '@uaena/shared'
import { Home } from '../../views/home'
import { publicList } from '../../lib/public-data'
import { readHome } from '../../lib/read-queries'
import { pageMetadata, siteDescription } from '../../lib/seo'

export function generateMetadata() {
  return pageMetadata({ title: `${artist.name} 非官方粉絲基地`, description: siteDescription, path: '/' })
}

const latinFont = `/fonts/noto-sans-${webPackage.dependencies['@fontsource-variable/noto-sans']}/noto-sans-latin-wght-normal.woff2`

export default async function HomePage() {
  const client = new QueryClient()
  await client.fetchQuery(readHome(publicList))
  return <><link rel="preload" href={latinFont} as="font" type="font/woff2" crossOrigin="anonymous" /><HydrationBoundary state={dehydrate(client)}><Home now={Date.now()} /></HydrationBoundary></>
}
