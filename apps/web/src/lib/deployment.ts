import { isIP } from 'node:net'

export function publicOrigin() {
  const value = process.env.PUBLIC_ORIGIN
  const requirePublic = process.env.REQUIRE_HTTPS === 'true' || process.env.SITE_INDEXABLE === 'true'
  if (!value && !requirePublic) return null
  const url = value ? URL.parse(value) : null
  if (!url || !['https:', 'http:'].includes(url.protocol)
      || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('PUBLIC_ORIGIN 必須是網站來源網址')
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '')
  if (requirePublic && (url.protocol !== 'https:' || isIP(hostname)
      || !hostname.includes('.') || /(?:^|\.)(localhost|local|internal)$/.test(hostname))) {
    throw new Error('PUBLIC_ORIGIN 必須使用正式 HTTPS 網域')
  }
  return url.origin
}

export function siteIndexable() {
  return process.env.SITE_INDEXABLE === 'true' && Boolean(publicOrigin())
}
