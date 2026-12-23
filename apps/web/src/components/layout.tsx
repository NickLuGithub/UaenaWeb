'use client'

import { CalendarDays, Disc3, House, Mic2, Moon, Newspaper, Sun, Ticket, Youtube } from 'lucide-react'
import { type ReactNode, useEffect, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { artist } from '@uaena/shared'
import { usePreferences } from '../lib/stores'

const links = [
  { to: '/', label: '首頁', icon: House },
  { to: '/news', label: '最新消息', icon: Newspaper },
  { to: '/concerts', label: '巡迴演唱會', icon: CalendarDays },
  { to: '/fan-chant', label: '應援練習', icon: Mic2 },
  { to: '/wallet', label: '我的票夾', icon: Ticket },
]
export function Brand() {
  return <Link className="brand" href="/" aria-label="UAENA HUB 首頁"><span className="brand-icon"><Disc3 size={21} strokeWidth={1.6} /></span><span>UAENA<span className="brand-accent"> HUB</span></span></Link>
}
export function ThemeToggle() {
  const theme = usePreferences(state => state.theme)
  const setTheme = usePreferences(state => state.setTheme)
  const systemDark = useSyncExternalStore(subscribeTheme, prefersDark, () => false)
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  return <button className="icon-button theme-button" aria-label={dark ? '切換淺色模式' : '切換深色模式'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={20} /> : <Moon size={19} />}
  </button>
}

function prefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function subscribeTheme(update: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

export function Appearance() {
  const theme = usePreferences(state => state.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [theme])
  return null
}

function NavLink({ to, children }: { to: string; children: ReactNode }) {
  const pathname = usePathname()
  const active = to === pathname || (to !== '/' && pathname.startsWith(`${to}/`))
  return <Link prefetch={false} href={to} className={active ? 'active' : undefined}
    aria-current={active ? 'page' : undefined}>{children}</Link>
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return <>
    <a className="skip-link" href="#main">跳至主要內容</a>
    <header className="site-header">
      <div className="container header-content"><Brand />
        <nav aria-label="主導覽" className="desktop-nav">
          {links.map(({ to, label }) => <NavLink to={to} key={to}>{label}</NavLink>)}
        </nav>
        <ThemeToggle />
      </div>
    </header>
    <main id="main">{children}</main>
    <footer className="site-footer">
      <div className="container footer-content"><div><Brand /><p>UAENA HUB 是 {artist.name} 的非官方粉絲網站。</p></div>
        <div className="footer-links"><a href={artist.officialYouTube} target="_blank" rel="noopener noreferrer"><Youtube size={17} />{artist.name} 官方頻道</a><Link prefetch={false} href="/admin">管理後台</Link></div>
      </div>
    </footer>
    <nav aria-label="手機主導覽" className="mobile-nav">
      {links.map(({ to, label, icon: Icon }) => <NavLink to={to} key={to}><Icon size={20} /><span>{label}</span></NavLink>)}
    </nav>
  </>
}
