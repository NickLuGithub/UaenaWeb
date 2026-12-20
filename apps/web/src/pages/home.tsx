import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarDays, ChevronRight, Heart, MapPin, Mic2, Music2, Play, Radio, Sparkles, Ticket, Youtube } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { categories, concertSaleLabels, type ConcertItem, type HomeData, type NewsItem, type Song, type Video } from '@uaena/shared'
import { api } from '../lib/api'
import { formatDate, formatTime } from '../lib/time'
import { calendarDateLabel } from '../lib/calendar'
import { Badge, Countdown, DataState, External, SectionTitle } from '../components/common'
import { Button } from '../components/ui/button'

export function NewsRow({ item }: { item: NewsItem }) {
  return <Link className="news-row" to={`/news/${item.slug}`}>
    <span className={`news-icon category-${item.category.toLowerCase()}`}>{item.category === 'MUSIC' ? <Music2 size={19} /> : item.category === 'CONCERT' ? <CalendarDays size={19} /> : <Radio size={19} />}</span>
    <div className="news-row-body"><div className="item-meta"><span>{categories[item.category]}</span><span className="meta-dot" /><time dateTime={item.publishedAt ?? undefined}>{formatDate(item.publishedAt)}</time>{item.isDemo && <Badge kind="demo">DEMO</Badge>}</div>
      <h3>{item.title}</h3><p>{item.summary}</p>
    </div>
    <ChevronRight size={18} className="row-arrow" />
  </Link>
}

export function ConcertCard({ item, showSaleStatus = false }: { item: ConcertItem; showSaleStatus?: boolean }) {
  const demo = item.isDemo || item.tour.isDemo
  return <Link className="concert-card" to={`/concerts/${item.id}`}>
    <span className="feature-icon"><MapPin size={19} /></span>
    <div><div className="item-meta">{item.tour.title}{demo && <Badge kind="demo">DEMO</Badge>}</div><h3>{item.title}</h3>
      <p>{item.venue.name} · {item.venue.city}</p>
      <p>{item.startsAt ? formatTime(item.startsAt, item.venue.timeZone) : item.calendarDate
        ? `${calendarDateLabel(item.calendarDate)} · 開演時間待公布`
        : '日期待公布'}</p>
      {showSaleStatus && <Badge>{concertSaleLabels[item.saleStatus]}</Badge>}
    </div>
    <ChevronRight size={18} className="row-arrow" />
  </Link>
}

export function SongCard({ song, index = 0 }: { song: Song; index?: number }) {
  return <Link className="song-card" to={`/fan-chant/${song.id}`}>
    <span className={`song-icon song-tone-${index % 3}`}><Music2 size={25} /></span>
    <div><h3>{song.title}</h3><p>{[song.koreanTitle, song.album?.title].filter(Boolean).join(' · ') || 'IU'}</p></div>
    <span className="play-icon"><Play size={16} /></span>
  </Link>
}

function VideoFeature({ video }: { video: Video }) {
  const [playing, setPlaying] = useState(false)
  return <article className="video-feature">
    {playing
      ? <iframe title={video.title} src={`https://www.youtube.com/embed/${video.youtubeId}?autoplay=1`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      : <button className="video-preview" onClick={() => setPlaying(true)} aria-label={`播放 ${video.title}`}><span><Play size={25} fill="currentColor" /></span></button>}
    <div className="video-caption"><div><h3>{video.title}</h3><p>IU · {formatDate(video.publishedAt)}</p></div><External href={`https://www.youtube.com/watch?v=${video.youtubeId}`}>YouTube</External></div>
  </article>
}

export function Home() {
  const motionReduced = useReducedMotion()
  const home = useQuery({ queryKey: ['home'], queryFn: ({ signal }) => api<HomeData>('/home', { signal }), refetchInterval: 60_000 })
  const data = home.data
  function state(content: ReactNode, empty: string) {
    return content || <DataState loading={home.isPending} error={home.error} retry={() => void home.refetch()} empty={empty} />
  }
  return <div className="container home">
    <section className="hero" aria-labelledby="hero-title">
      <motion.div className="hero-content" initial={motionReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <div className="hero-kicker"><Sparkles size={14} /> 給每一位 UAENA</div>
        <h1 id="hero-title">與 IU 一起<span>發光</span></h1>
        <p>收藏每一份消息，期待下一次相見。<br />從舞台到耳機，讓我們一起唱出應援。</p>
        <div className="hero-actions">
          <Button asChild className="hero-primary"><Link to="/fan-chant"><Mic2 size={18} />開始應援練習<ArrowRight size={16} /></Link></Button>
          <Button asChild variant="outline" className="hero-secondary"><Link to="/concerts"><CalendarDays size={18} />探索巡迴演唱會</Link></Button>
        </div>
      </motion.div>
      <span className="hero-credit"><span /> 原創舞台示意</span>
    </section>
    <section className="ticket-feature" aria-labelledby="next-ticket">
      <div className="ticket-copy"><span className="feature-icon ticket-icon"><Ticket size={24} /></span><div><p className="eyebrow" id="next-ticket">下一場售票倒數</p>
        {data?.nextSale ? <h2>{data.nextSale.concert.title} · {data.nextSale.ticket.name} <Badge kind={data.nextSale.concert.isDemo || data.nextSale.concert.tour.isDemo ? 'demo' : ''}>{data.nextSale.concert.isDemo || data.nextSale.concert.tour.isDemo ? 'DEMO' : '即將售票'}</Badge></h2> : <h2>{home.isPending ? '載入售票資料…' : home.error ? '暫時無法載入' : '目前沒有即將開始的售票'}</h2>}
        {data?.nextSale && <p className="ticket-date">{formatTime(data.nextSale.ticket.startsAt, data.nextSale.concert.venue.timeZone)} · {data.nextSale.concert.venue.city}時間</p>}</div></div>
      {data?.nextSale?.ticket.startsAt && <Countdown instant={data.nextSale.ticket.startsAt} compact />}
      {home.error && <Button variant="outline" onClick={() => void home.refetch()}>重新載入</Button>}
      <Link className="text-link ticket-link" to={data?.nextSale ? `/concerts/${data.nextSale.concert.id}` : '/concerts'}>場次詳情 <ArrowRight size={16} /></Link>
    </section>
    <div className="home-grid">
      <section><SectionTitle title="最新消息" link="/news" />
        {state(data?.news.length ? <div className="news-list">{data.news.map(item => <NewsRow key={item.id} item={item} />)}</div> : null, '目前沒有已發布的消息')}
      </section>
      <section><SectionTitle title="近期演唱會" link="/concerts" />
        {state(data?.concerts.length ? <div className="stack">{data.concerts.map(item => <ConcertCard key={item.id} item={item} />)}</div> : null, '目前沒有近期演出')}
      </section>
      <section><SectionTitle title="官方 YouTube 影片" link={undefined}><p className="muted video-sub"><Youtube size={16} />本站收錄的最新上傳</p></SectionTitle>
        {state(data?.video ? <VideoFeature key={data.video.id} video={data.video} /> : null, '目前沒有收錄官方影片')}
      </section>
      <section><SectionTitle title="熱門應援歌曲" link="/fan-chant"><p className="muted video-sub"><Heart size={16} />跟著影片開口練習</p></SectionTitle>
        {state(data?.songs.length ? <div className="stack">{data.songs.map((song, index) => <SongCard key={song.id} song={song} index={index} />)}</div> : null, '目前沒有精選歌曲')}
      </section>
    </div>
  </div>
}
