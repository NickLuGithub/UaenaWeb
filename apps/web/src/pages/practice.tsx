import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ChevronRight, Maximize, Mic2, Minimize, Timer } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import type { ChantCue, ChantVersion, Song } from '@uaena/shared'
import { BackLink, Badge, DataState, External, PageTitle } from '../components/common'
import { Button } from '../components/ui/button'
import { api } from '../lib/api'
import { cueAt, seekSeconds, type Playback } from '../lib/chant'
import { usePreferences } from '../lib/stores'
import { cueTime } from '../lib/time'
import { useYouTube } from '../lib/youtube'

const playbackLabels: Record<Playback, string> = {
  loading: '載入播放器', ready: '準備播放', playing: '播放中', paused: '已暫停',
  buffering: '影片緩衝中', ended: '播放結束', error: '播放發生問題'
}
function CueCopy({ cue }: { cue: ChantCue }) {
  return <><strong lang="ko">{cue.korean}</strong>{cue.romanization && <small lang="ko-Latn">{cue.romanization}</small>}{cue.mandarin && <small>{cue.mandarin}</small>}</>
}
function PracticePlayer({ version }: { version: ChantVersion }) {
  const player = useYouTube(version.songVideo.youtubeId, version.songVideo.title)
  const { practice, setPractice, offset, setOffset } = usePreferences()
  const ready = !['loading', 'error'].includes(player.playback)
  const cues = cueAt(version.cues, player.currentMs, offset)
  const current = ready && player.playback !== 'ended' ? cues.current : undefined
  const next = player.playback === 'ended' ? undefined : cues.next
  const countdown = cues.countdownMs
  return <div className={`practice-grid ${practice ? 'big-practice' : ''}`}>
    <section className="practice-video">
      <div className="player-shell"><div className="player-host" ref={player.host} />
        {player.playback === 'loading' && <span className="player-loading" role="status">載入 YouTube 播放器…</span>}
      </div>
      {player.error && <div className="player-error" role="alert"><AlertCircle size={20} /><p>{player.error}</p><Button onClick={player.retry} variant="outline">重試</Button></div>}
      <div className="practice-player-tools"><span role="status">{playbackLabels[player.playback]}</span><External href={`https://www.youtube.com/watch?v=${version.songVideo.youtubeId}`}>在 YouTube 開啟</External></div>
      <div className="detail-panel offset-box">
        <label htmlFor="chant-offset">提示偏移 <output>{offset > 0 ? '+' : ''}{offset} ms</output></label>
        <input id="chant-offset" type="range" min="-3000" max="3000" step="100" value={offset} onChange={e => setOffset(Number(e.target.value))} />
        <div className="practice-player-tools"><small>正值讓應援提示提前出現。</small><Button variant="ghost" onClick={() => setOffset(0)}>重設</Button></div>
      </div>
    </section>
    <section className="practice-cues">
      <div className="section-heading"><h2>應援提示</h2><Button variant="outline" onClick={() => setPractice(!practice)} aria-pressed={practice}>{practice ? <Minimize size={17} /> : <Maximize size={17} />}{practice ? '一般模式' : '大字模式'}</Button></div>
      <div className={`now-cue ${current ? 'is-active' : ''}`}>
        <span className="item-meta"><Mic2 size={17} /> 目前應援</span>
        {current ? <CueCopy cue={current} /> : <strong>{player.playback === 'ended' ? '練習完成' : ready ? '等待應援時機' : '等待播放器'}</strong>}
      </div>
      <div className="next-cue"><div><span className="item-meta">下一段</span><strong lang={next ? 'ko' : undefined}>{next?.korean ?? '已到最後一段'}</strong></div>
        {next && countdown !== null && ready && <span className="cue-countdown"><Timer size={17} />{(countdown / 1000).toFixed(1)} 秒</span>}
      </div>
      <div className="cue-timeline" aria-label="應援時間軸">
        {version.cues.length === 0 && <DataState empty="這個應援版本尚無提示" />}
        {version.cues.map(cue => <button key={cue.id} type="button" disabled={!ready}
          className={`cue-row ${current?.id === cue.id ? 'is-active' : ''}`}
          aria-current={current?.id === cue.id ? 'true' : undefined}
          onClick={() => player.seek(seekSeconds(cue.startMs, offset))}>
          <time>{cueTime(cue.startMs)}</time><span><CueCopy cue={cue} /></span><ChevronRight size={17} />
        </button>)}
      </div>
    </section>
  </div>
}
export function Practice() {
  const { songId } = useParams()
  const [chosen, setChosen] = useState('')
  const path = `/songs/${encodeURIComponent(songId ?? '')}`
  const song = useQuery({ queryKey: ['song', songId], queryFn: ({ signal }) => api<Song>(path, { signal }) })
  const versions = useQuery({ queryKey: ['versions', songId], queryFn: ({ signal }) => api<{ items: ChantVersion[] }>(`${path}/chants`, { signal }) })
  const selected = versions.data?.items.find(item => item.id === chosen) ?? versions.data?.items[0]
  return <div className="container interior">
    <BackLink to="/fan-chant">返回應援歌曲</BackLink>
    {song.data ? <PageTitle title={song.data.title}>{[song.data.koreanTitle, song.data.album?.title, 'IU'].filter(Boolean).join(' · ')}</PageTitle> :
      <DataState loading={song.isPending} error={song.error} retry={() => void song.refetch()} />}
    {selected ? <>
      <div className="filter-bar practice-filter"><label className="filter-select">應援版本<select value={selected.id} onChange={e => setChosen(e.target.value)}>
        {versions.data?.items.map(item => <option key={item.id} value={item.id}>{item.name} · {item.songVideo.title}</option>)}
      </select></label>{selected.isDemo && <Badge kind="demo">DEMO · 原創示範提示</Badge>}</div>
      <PracticePlayer key={selected.id} version={selected} />
    </> : <DataState loading={versions.isPending} error={versions.error} retry={() => void versions.refetch()} empty="此歌曲尚無已發布的應援版本" />}
  </div>
}
