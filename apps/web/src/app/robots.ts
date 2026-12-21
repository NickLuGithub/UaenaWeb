import type { MetadataRoute } from 'next'
import { siteIndexable } from '../lib/deployment'
import { absoluteUrl } from '../lib/seo'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
    sitemap: siteIndexable() ? absoluteUrl('/sitemap.xml') : undefined,
  }
}
