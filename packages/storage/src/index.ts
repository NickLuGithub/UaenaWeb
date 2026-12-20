import { createReadStream } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Readable } from 'node:stream'

export interface StorageProvider {
  put(key: string, content: Uint8Array): Promise<void>
  open(key: string): Readable
  delete(key: string): Promise<void>
}

export class LocalStorageProvider implements StorageProvider {
  constructor(private readonly directory: string) {}

  private path(key: string) {
    if (!/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(key) || key.split('/').some(segment => segment === '.' || segment === '..')) {
      throw new Error('無效的儲存鍵')
    }
    const base = resolve(this.directory)
    const path = resolve(base, key)
    if (!path.startsWith(base.endsWith(sep) ? base : base + sep)) throw new Error('無效的儲存鍵')
    return path
  }

  async put(key: string, content: Uint8Array) {
    const path = this.path(key)
    const temporary = `${path}.${randomUUID()}.tmp`
    await mkdir(dirname(path), { recursive: true })
    try {
      await writeFile(temporary, content, { flag: 'wx' })
      await rename(temporary, path)
    } finally {
      await rm(temporary, { force: true })
    }
  }

  open(key: string) { return createReadStream(this.path(key)) }
  async delete(key: string) { await rm(this.path(key), { force: true }) }
}
