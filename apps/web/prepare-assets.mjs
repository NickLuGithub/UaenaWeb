import { cp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const packageFile = require.resolve('flag-icons/package.json')
await cp(new URL('./flags/4x3/', pathToFileURL(packageFile)), new URL('./public/flags/', import.meta.url), { recursive: true })
