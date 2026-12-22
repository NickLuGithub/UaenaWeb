import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { connection } from 'next/server'
import { siteDescription, siteName } from '../lib/seo'
import { Providers } from './providers'
import '../style.css'
import '../views/concerts.css'

export const metadata: Metadata = { title: siteName, description: siteDescription }
export const viewport: Viewport = { themeColor: [
  { media: '(prefers-color-scheme: light)', color: '#f9f6f2' },
  { media: '(prefers-color-scheme: dark)', color: '#17121e' },
] }

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection()
  return <html lang="zh-TW"><head><link rel="stylesheet" href="/fonts/noto.css" /></head><body><Providers>{children}</Providers></body></html>
}
