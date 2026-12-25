import { db } from '@uaena/database'
import { createWorker, PSM, type Worker } from 'tesseract.js'
import { createRequire } from 'node:module'
import { readFile, utimes, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { TicketParserRegistry } from '../../worker/src/tickets/parser'

const local = createRequire(import.meta.url)
const timeout = Number(process.env.OCR_JOB_TIMEOUT_SECONDS || 90)
const languages = (process.env.OCR_LANGUAGES || 'eng+chi_tra').split('+')
interface OcrProvider {
  recognizeImage(input: Buffer): Promise<import('tesseract.js').Page>
  getSupportedLanguages(): string[]
  getEngineInfo(): { engine: string; engineVersion: string }
  healthCheck(): Promise<void>
}
class TesseractOcrProvider implements OcrProvider {
  getSupportedLanguages() {
    return ['eng', 'chi_tra']
  }
  getEngineInfo() {
    return { engine: 'Tesseract.js', engineVersion: '6.0.1' }
  }
  async healthCheck() {
    if ((process.env.OCR_PROVIDER || 'tesseract') !== 'tesseract') throw Error()
    for (const code of languages) {
      if (!this.getSupportedLanguages().includes(code)) throw Error()
      const dir = local('@tesseract.js-data/' + code).langPath
      await writeFile('/tmp/' + code + '.traineddata.gz', await readFile(dir + '/' + code + '.traineddata.gz'))
    }
  }
  async recognizeImage(input: Buffer) {
    const image = sharp(input).greyscale().normalize().sharpen()
    const { width, height } = await image.metadata()
    if (Math.min(width, height) < 80) throw Error()
    const data = await image
      .resize({ width: 2200, height: 2200, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer()
    const worker: Worker = await createWorker(languages, 1, {
      langPath: '/tmp',
      cacheMethod: 'none',
      errorHandler: () => {},
    })
    try {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
      return (await worker.recognize(data, { rotateAuto: true }, { text: true, blocks: true })).data
    } finally {
      await worker.terminate()
    }
  }
}
const provider = new TesseractOcrProvider()
const registry = new TicketParserRegistry()
let running = true
for (const sig of ['SIGTERM', 'SIGINT'])
  process.once(sig, () => {
    running = false
  })
async function processOne() {
  const [job] = await db.$queryRaw<{ id: string; input: Buffer; attempts: number; maxAttempts: number }[]>`
    UPDATE "OcrJob" SET status='PROCESSING', attempts=attempts+1, "startedAt"=now(), "updatedAt"=now(),
      "leaseExpiresAt"=now()+(${timeout + 10} * interval '1 second')
    WHERE id=(SELECT id FROM "OcrJob" WHERE "expiresAt">now() AND attempts<"maxAttempts" AND
      ((status='PENDING' AND "availableAt"<=now()) OR (status='PROCESSING' AND "leaseExpiresAt"<now()))
      ORDER BY "availableAt" FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id,input,attempts,"maxAttempts"`
  if (!job) return false
  const where = {
    id: job.id,
    status: 'PROCESSING' as const,
    attempts: job.attempts,
    expiresAt: { gt: new Date() },
  }
  // 逾時終止整個程序及 WASM 執行緒，Compose 重啟後回收租約。
  const timer = setTimeout(() => process.exit(1), timeout * 1000)
  try {
    const page = await provider.recognizeImage(Buffer.from(job.input))
    const parser = registry.select(page.text)
    const parsedFields = parser.parse(page.text)
    const hasText = /[\p{L}\p{N}]/u.test(page.text)
    const hasFields = Object.keys(parsedFields).some((key) => key !== 'ticketPlatform')
    const errorCode = !hasText ? 'NO_TEXT' : !hasFields ? 'NO_FIELDS' : null
    const lines = page.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)) ?? []
    const fieldConfidence = Object.fromEntries(
      Object.entries(parsedFields).map(([key, value]) => {
        const line = lines.find((l) => parser.parse(l.text)[key as keyof typeof parsedFields] === value)
        return [key, line && line.confidence >= Number(process.env.OCR_THRESHOLD || 85) ? '已辨識' : '需要確認']
      }),
    )
    await db.$transaction(async (tx) => {
      const changed = await tx.ocrJob.updateMany({
        where: { ...where, expiresAt: { gt: new Date() } },
        data: {
          status: 'NEEDS_REVIEW',
          ...provider.getEngineInfo(),
          completedAt: new Date(),
          leaseExpiresAt: null,
          errorCode,
        },
      })
      if (changed.count)
        await tx.ocrResult.create({
          data: { jobId: job.id, parsedFields, fieldConfidence, parserType: parser.type },
        })
    })
    console.log(JSON.stringify({ service: 'ocr', stage: 'processed' }))
  } catch {
    await db.ocrJob.updateMany({
      where,
      data: {
        status: job.attempts >= job.maxAttempts - 1 ? 'FAILED' : 'PENDING',
        leaseExpiresAt: null,
        errorCode: 'OCR_FAILED',
        availableAt: new Date(Date.now() + 2000 * 2 ** job.attempts),
      },
    })
  } finally {
    clearTimeout(timer)
  }
  return true
}
async function cleanup() {
  const now = new Date()
  await db.$transaction(async (tx) => {
    await tx.ocrJob.updateMany({
      where: { expiresAt: { lte: now }, input: { not: null } },
      data: { status: 'EXPIRED', input: null },
    })
    await tx.ocrResult.deleteMany({ where: { job: { status: 'EXPIRED' } } })
    await tx.ocrJob.updateMany({
      where: {
        status: 'PROCESSING',
        leaseExpiresAt: { lt: now },
        attempts: { gte: tx.ocrJob.fields.maxAttempts },
      },
      data: { status: 'FAILED', errorCode: 'TIMEOUT' },
    })
  })
}
await provider.healthCheck()
await writeFile('/tmp/ocr-live', '')
let next = 0
while (running) {
  try {
    if (Date.now() >= next) {
      await cleanup()
      await utimes('/tmp/ocr-live', new Date(), new Date())
      next = Date.now() + 5000
    }
    if (process.env.OCR_ENABLED === 'false' || !(await processOne())) await sleep(1000)
  } catch {
    console.error('{"service":"ocr","error":"QUEUE"}')
    await sleep(3000)
  }
}
await db.$disconnect()
