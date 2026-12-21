import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Admin } from '../../../views/admin'

export const metadata: Metadata = { title: '管理後台 · UAENA HUB', robots: { index: false, follow: false } }

export default async function AdminPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params
  if (section.length > 1) notFound()
  return <Admin section={section[0]} />
}
