import { db } from '@uaena/database'
import { setTimeout } from 'node:timers/promises'

export interface SourceAdapter {
  readonly sourceId: string
  fetch(signal: AbortSignal): Promise<readonly {
    title: string; sourceUrl: string; originalLanguage: string; publishedAt?: Date
  }[]>
}

const signal = new AbortController()
process.once('SIGINT', () => signal.abort())
process.once('SIGTERM', () => signal.abort())

async function main() {
  const schedule = Number(process.env.SCHEDULER_INTERVAL_SECONDS ?? 300)
  const interval = Number.isFinite(schedule) ? Math.max(60, schedule) * 1000 : 300_000
  while (!signal.signal.aborted) {
    try {
      if (process.env.SCHEDULER_INTERVAL_SECONDS) {
        const result = await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } })
        console.log(JSON.stringify({ service: 'scheduler', expiredSessions: result.count }))
      } else {
        const activeSources = await db.newsSource.count({ where: { active: true } })
        console.log(JSON.stringify({ service: 'worker', activeSources, adapters: 0 }))
      }
    } catch (error) {
      console.error(JSON.stringify({ service: 'worker', error: String(error) }))
    }
    await setTimeout(interval, undefined, { signal: signal.signal }).catch(() => {})
  }
}
main().finally(() => db.$disconnect())
