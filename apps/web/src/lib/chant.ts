import type { ChantCue } from '@uaena/shared'

export type Playback = 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error'
export function playerState(code: number): Playback {
  switch (code) {
    case 0: return 'ended'
    case 1: return 'playing'
    case 2: return 'paused'
    case 3: return 'buffering'
    default: return 'ready'
  }
}
export function cueAt(cues: readonly ChantCue[], currentMs: number, offset: number) {
  const time = currentMs + offset
  const index = cues.findIndex(cue => cue.endMs > time)
  const candidate = cues[index]
  const current = candidate && candidate.startMs <= time ? candidate : undefined
  const next = current ? cues[index + 1] : candidate
  return { current, next, countdownMs: next ? Math.max(0, next.startMs - time) : null }
}
export const seekSeconds = (startMs: number, offset: number) => Math.max(0, (startMs - offset) / 1000)
