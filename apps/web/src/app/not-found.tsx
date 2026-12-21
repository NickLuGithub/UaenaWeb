import Link from 'next/link'

export default function NotFound() {
  return <main className="container interior">
    <h1>找不到這個頁面</h1>
    <Link href="/">返回首頁</Link>
  </main>
}
