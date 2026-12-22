'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarDays, ChevronRight, Disc3, Film, Mic2, Music2, Play, Radio, Ticket } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { artist, categories, concertSaleLabels, type ConcertItem, type NewsItem, type Song, type Video } from '@uaena/shared'
import { readApi } from '../lib/api'
import { readHome } from '../lib/read-queries'
import { countryLabel, formatTime } from '../lib/time'
import { calendarDateLabel } from '../lib/calendar'
import { Badge, Countdown, DataState, External, LocalTime, SectionTitle } from '../components/common'
import { CountryFlag } from '../components/country-flag'
import { LanguageText } from '../components/language-text'
import { MediaImage } from '../components/media-image'
import { Button } from '../components/ui/button'

export function NewsRow({ item }: { item: NewsItem }) {
  const Icon = { OFFICIAL: Radio, MUSIC: Music2, CONCERT: CalendarDays, DRAMA: Film, OTHER: Radio }[item.category]
  const icon = <span className={`news-icon category-${item.category.toLowerCase()}`}><Icon size={21} aria-hidden /></span>
  return <article className="news-row">
    <MediaImage asset={item.media} className="news-thumbnail" sizes="(max-width: 600px) 94px, 152px" fallback={icon} />
    <div className="news-row-body">
      <div className="item-meta"><span>{categories[item.category]}</span><span className="meta-dot" /><LocalTime instant={item.publishedAt} dateOnly />{item.isDemo && <Badge kind="demo">DEMO</Badge>}</div>
      <h3><Link prefetch={false} href={`/news/${item.slug}`}><span><LanguageText text={item.title} /></span><ChevronRight size={18} className="row-arrow" aria-hidden /></Link></h3>
      <p><LanguageText text={item.summary} /></p>
      <div className="news-byline"><External href={item.sourceUrl}><LanguageText text={item.source.name} /></External><span>更新於 <LocalTime instant={item.updatedAt} dateOnly /></span></div>
    </div>
  </article>
}

export function ConcertCard({ item }: { item: ConcertItem }) {
  const demo = item.isDemo || item.tour.isDemo
  const date = item.startsAt ? formatTime(item.startsAt, item.venue.timeZone) : item.calendarDate
    ? `${calendarDateLabel(item.calendarDate)} · 開演時間待公布` : '日期待公布'
  return <Link prefetch={false} className="concert-card" href={`/concerts/${item.id}`}>
    <div className="concert-card-location"><CountryFlag code={item.venue.country} /><strong>{item.venue.city}</strong></div>
    <div className="concert-card-copy"><div className="item-meta">{item.tour.title}{demo && <Badge kind="demo">DEMO</Badge>}</div>
      <h3><LanguageText text={item.title} /></h3><p><LanguageText text={item.venue.name} /></p><p>{date}</p>
    </div>
    <Badge>{concertSaleLabels[item.saleStatus]}</Badge>
    <ChevronRight size={18} className="row-arrow" aria-hidden />
  </Link>
}

export function SongCard({ song }: { song: Song }) {
  return <article className="song-card">
    <SongArtwork song={song} />
    <div><h3><Link prefetch={false} href={`/fan-chant/${song.id}`}><LanguageText text={song.title} /></Link></h3>
      <p>{song.koreanTitle && <span lang="ko">{song.koreanTitle}</span>}{song.koreanTitle && song.album && ' · '}
        {song.album && <LanguageText text={song.album.title} />}{!song.koreanTitle && !song.album && artist.name}</p></div>
    <span className="play-icon" aria-hidden><Play size={16} /></span>
  </article>
}

export function SongArtwork({ song }: { song: Song }) {
  return <MediaImage asset={song.album?.cover} className="song-artwork" sizes="(max-width: 700px) 82px, 140px"
    fallback={<span className="song-icon"><Disc3 size={29} aria-hidden /></span>} />
}

function VideoFeature({ video }: { video: Video }) {
  const [playing, setPlaying] = useState(false)
  return <article className="video-feature">
    {playing
      ? <iframe title={video.title} src={`https://www.youtube.com/embed/${video.youtubeId}?autoplay=1`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      : <button className="video-preview" onClick={() => setPlaying(true)} aria-label={`播放 ${video.title}`}><span><Play size={25} fill="currentColor" /></span></button>}
    <div className="video-caption"><div><h3>{video.title}</h3><p>{artist.name} · <LocalTime instant={video.publishedAt} dateOnly /></p></div><External href={`https://www.youtube.com/watch?v=${video.youtubeId}`}>YouTube</External></div>
  </article>
}

export function Home({ now }: { now: number }) {
  const home = useQuery({ ...readHome(readApi), refetchInterval: 60_000 })
  const data = home.data
  const hero = data?.hero
  const crop = hero ? {
    '--hero-desktop': `${hero.desktopX}% ${hero.desktopY}%`,
    '--hero-mobile': `${hero.mobileX}% ${hero.mobileY}%`,
  } as CSSProperties : undefined
  function state(content: ReactNode, empty: string) {
    return content || <DataState loading={home.isPending} error={home.error} retry={() => void home.refetch()} empty={empty} />
  }
  return <div className="container home">
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-orbits" aria-hidden />
      <MediaImage asset={hero?.media} className="hero-media" style={crop} priority
        sizes="(max-width: 700px) 100vw, (max-width: 1272px) 46vw, 552px" />
      <div className="hero-content">
        <h1 id="hero-title">UAENA <em>HUB</em></h1>
        <p>從下一場演出，到下一句應援。<br />{artist.name} 的非官方粉絲基地。</p>
        <div className="hero-actions">
          <Button asChild className="hero-primary"><Link prefetch={false} href="/fan-chant"><Mic2 size={18} />開始應援練習<ArrowRight size={16} /></Link></Button>
          <Button asChild variant="outline" className="hero-secondary"><Link prefetch={false} href="/concerts"><CalendarDays size={18} />探索巡迴演唱會</Link></Button>
        </div>
      </div>
    </section>
    <section className="ticket-feature" aria-labelledby="next-ticket">
      <div className="ticket-copy"><span className="feature-icon ticket-icon"><Ticket size={24} /></span><div><p className="eyebrow" id="next-ticket">下一場售票倒數</p>
        {data?.nextSale ? <h2>{data.nextSale.concert.title} · {data.nextSale.ticket.name} <Badge kind={data.nextSale.concert.isDemo || data.nextSale.concert.tour.isDemo ? 'demo' : ''}>{data.nextSale.concert.isDemo || data.nextSale.concert.tour.isDemo ? 'DEMO' : '即將售票'}</Badge></h2> : <h2>{home.isPending ? '載入售票資料…' : home.error ? '暫時無法載入' : '目前沒有即將開始的售票'}</h2>}
        {data?.nextSale && <p className="ticket-date">{formatTime(data.nextSale.ticket.startsAt, data.nextSale.concert.venue.timeZone)} · {data.nextSale.concert.venue.city}時間</p>}</div></div>
      {data?.nextSale?.ticket.startsAt && <Countdown instant={data.nextSale.ticket.startsAt} initialNow={now} compact />}
      {home.error && <Button variant="outline" onClick={() => void home.refetch()}>重新載入</Button>}
      <Link prefetch={false} className="text-link ticket-link" href={data?.nextSale ? `/concerts/${data.nextSale.concert.id}` : '/concerts'}>{data?.nextSale ? '場次詳情' : '查看演唱會'} <ArrowRight size={16} /></Link>
    </section>
    <div className="home-grid">
      <section><SectionTitle title="最新消息" link="/news" />
        {state(data?.news.length ? <div className="news-list">{data.news.map(item => <NewsRow key={item.id} item={item} />)}</div> : null, '目前沒有已發布的消息')}
      </section>
      <section><SectionTitle title="下一場演唱會" link="/concerts" />
        {state(data?.concerts.length ? <ConcertCard item={data.concerts[0]!} /> : null, '目前沒有近期演出')}
        <div className="tour-index">
          <h3>世界巡演站點</h3>
          {state(data?.countries.length ? <ul>{data.countries.map(({ country, cities, isDemo }) =>
            <li key={country}><Link prefetch={false} href={`/concerts?view=list&country=${country}`}>
              <CountryFlag code={country} /><span>{countryLabel(country)}<small>{cities.join('、')}</small></span>{isDemo && <Badge kind="demo">DEMO</Badge>}
            </Link></li>)}</ul> : null, '目前沒有已發布的巡演站點')}
        </div>
      </section>
      <section><SectionTitle title="官方 YouTube 影片" />
        {state(data?.video ? <VideoFeature key={data.video.id} video={data.video} /> : null, '目前沒有收錄官方影片')}
      </section>
      <section><SectionTitle title="熱門應援歌曲" link="/fan-chant" />
        {state(data?.songs.length ? <div className="stack">{data.songs.map(song => <SongCard key={song.id} song={song} />)}</div> : null, '目前沒有精選歌曲')}
      </section>
    </div>
  </div>
}
