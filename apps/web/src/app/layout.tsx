import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { connection } from 'next/server'
import { siteDescription, siteName } from '../lib/seo'
import { Providers } from './providers'
import '../style.css'
import '../views/concerts.css'

export const metadata: Metadata = { title: siteName, description: siteDescription }
export const viewport: Viewport = { themeColor: '#faf7fc' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection()
  return <html lang="zh-TW"><body><Providers>{children}</Providers></body></html>
}
