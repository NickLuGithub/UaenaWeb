import { cp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const flagPackage = pathToFileURL(require.resolve('flag-icons/package.json'))
const iconPackage = pathToFileURL(require.resolve('lucide-react/package.json'))
await Promise.all([
  import('./prepare-fonts.mjs'),
  cp(new URL('./flags/4x3/', flagPackage), new URL('./public/flags/', import.meta.url), { recursive: true }),
  cp(new URL('./LICENSE', iconPackage), new URL('./public/licenses/lucide.txt', import.meta.url)),
])
