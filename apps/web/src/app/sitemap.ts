import type { MetadataRoute } from 'next'
import { siteIndexable } from '../lib/deployment'
import { publicList } from '../lib/public-data'
import { absoluteUrl, publicPaths } from '../lib/seo'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteIndexable()) return []
  const entries = await publicList<{ path: string; lastModified?: string }[]>('/seo/urls')
  return [
    ...publicPaths.map(path => ({ url: absoluteUrl(path)! })),
    ...entries.map(({ path, lastModified }) => ({ url: absoluteUrl(path)!, lastModified })),
  ]
}
