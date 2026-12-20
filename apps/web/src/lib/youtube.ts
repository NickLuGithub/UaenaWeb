import { useEffect, useRef, useState } from 'react'
import { playerState, type Playback } from './chant'

interface Player {
  getCurrentTime(): number
  getIframe(): HTMLIFrameElement
  seekTo(seconds: number, allowSeekAhead: boolean): void
  destroy(): void
}
interface YouTube {
  Player: new (node: HTMLElement, config: {
    videoId: string; host: string; playerVars: Record<string, string | number>;
    events: {
      onReady: (event: { target: Player }) => void
      onStateChange: (event: { data: number; target: Player }) => void
      onError: (event: { data: number }) => void
    }
  }) => Player
}
declare global {
  interface Window { YT?: YouTube; onYouTubeIframeAPIReady?: () => void }
}

let loading: Promise<YouTube> | undefined
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (loading) return loading
  loading = new Promise<YouTube>((resolve, reject) => {
    const script = document.createElement('script')
    const previous = window.onYouTubeIframeAPIReady
    const stop = () => {
      window.clearTimeout(timeout)
      window.onYouTubeIframeAPIReady = previous
      script.onerror = null
    }
    const fail = () => {
      stop()
      script.remove()
      reject(new Error('無法連線至 YouTube 播放器'))
    }
    const timeout = window.setTimeout(fail, 12_000)
    window.onYouTubeIframeAPIReady = () => {
      if (!window.YT?.Player) { fail(); return }
      stop()
      resolve(window.YT)
      previous?.()
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = fail
    document.head.append(script)
  }).catch(error => {
    loading = undefined
    throw error
  })
  return loading
}

export function useYouTube(videoId: string, title: string) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<Player | null>(null)
  const [playback, setPlayback] = useState<Playback>('loading')
  const [currentMs, setCurrentMs] = useState(0)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const wrapper = host.current
    if (!wrapper) return
    const mount = document.createElement('div')
    wrapper.replaceChildren(mount)
    let active = true
    let playerInstance: Player | undefined
    let sampleTimer = 0
    let readinessTimer = 0
    let state: Playback = 'loading'
    const sample = (target: Player) => {
      if (!active || state === 'buffering' || state === 'error') return
      const time = target.getCurrentTime()
      if (Number.isFinite(time) && time >= 0) setCurrentMs(Math.round(time * 1000))
    }
    const fail = (message: string) => {
      if (!active) return
      state = 'error'
      window.clearInterval(sampleTimer)
      window.clearTimeout(readinessTimer)
      setPlayback(state)
      setError(message)
    }
    loadApi().then(YT => {
      if (!active) return
      readinessTimer = window.setTimeout(() => fail('YouTube 播放器載入逾時'), 14000)
      playerInstance = new YT.Player(mount, {
        videoId, host: 'https://www.youtube.com',
        playerVars: { playsinline: 1, controls: 1, origin: window.location.origin },
        events: {
          onReady: ({ target }) => {
            if (!active || state === 'error') return
            window.clearTimeout(readinessTimer)
            player.current = target
            target.getIframe().title = title
            state = 'ready'
            setPlayback(state)
            sample(target)
            sampleTimer = window.setInterval(() => sample(target), 120)
          },
          onStateChange: ({ data, target }) => {
            if (!active || state === 'error') return
            state = playerState(data)
            setPlayback(state)
            sample(target)
          },
          onError: ({ data }) => fail(`YouTube 無法播放此影片（${data}）。`),
        }
      })
    }).catch((reason: unknown) => fail(reason instanceof Error ? reason.message : '播放器載入失敗'))
    return () => {
      active = false
      window.clearInterval(sampleTimer)
      window.clearTimeout(readinessTimer)
      player.current = null
      playerInstance?.destroy()
      wrapper.replaceChildren()
    }
  }, [videoId, title, attempt])

  return { host, playback, currentMs, error,
    seek: (seconds: number) => player.current?.seekTo(seconds, true),
    retry: () => { setPlayback('loading'); setCurrentMs(0); setError(''); setAttempt(value => value + 1) }
  }
}
