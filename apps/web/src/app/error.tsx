'use client'

import { DataState } from '../components/common'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="container interior"><DataState error={new Error('暫時無法載入頁面')} retry={reset} /></div>
}
