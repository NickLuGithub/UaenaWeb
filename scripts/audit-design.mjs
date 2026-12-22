import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import ts from 'typescript'

const failures = []
const reject = (file, message) => failures.push(`${file} · ${message}`)
const web = 'apps/web'
const typography = `${web}/src/typography.css`
const imageRenderer = `${web}/src/lib/share-image.tsx`
const allowedImages = new Map([
  [`${web}/src/components/media-image.tsx`, 'src={base}'],
  [`${web}/src/components/country-flag.tsx`, 'src={`/flags/${code}.svg`}'],
  [`${web}/src/views/admin-media.tsx`, 'src={`/api/v1${base}/${asset.id}/image`}'],
  [imageRenderer, 'src={flag}'],
])
const imageFile = /\.(?:apng|avif|bmp|gif|heic|ico|jpe?g|png|svg|tiff?|webp)$/i
const externalImage = /(?:https?:)?\/\/[^\s"'`<>]+\.(?:apng|avif|bmp|gif|heic|ico|jpe?g|png|svg|tiff?|webp)(?=[?#\s"'`<>]|$)/iu
const externalFont = /fonts\.(?:googleapis|gstatic)\.com|use\.typekit\.net|(?:https?:)?\/\/[^\s"'`<>]+\.(?:woff2?|ttf|otf|eot)(?=[?#\s"'`<>]|$)/iu
const require = createRequire(new URL('../apps/web/package.json', import.meta.url))
const flagPackage = require.resolve('flag-icons/package.json')

async function* walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  for (const item of entries) {
    const path = join(directory, item.name)
    if (path === 'assets/archive') continue
    if (item.isDirectory()) yield* walk(path)
    else yield path
  }
}

function auditJsx(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(tree)
      if (['img', 'Image', 'image', 'picture', 'source'].includes(name)) {
        const attrs = node.attributes.properties
        const imageSrc = attrs.find(attr => ts.isJsxAttribute(attr) && attr.name.getText(tree) === 'src')
        const hasSpread = attrs.some(ts.isJsxSpreadAttribute)
        if (hasSpread || !allowedImages.has(file) || imageSrc?.getText(tree) !== allowedImages.get(file)) {
          reject(file, '圖片應透過 MediaImage 或已登錄的共用呈現元件')
        }
      }
    }
    if (ts.isPropertyAssignment(node) && /^(?:fontFamily|font)$/.test(node.name.getText(tree).replace(/['"]/g, ''))) {
      if (file !== imageRenderer || node.initializer.getText(tree) !== "'Noto CJK'") reject(file, '元件內不得指定字體')
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
}

for (const directory of [`${web}/src`, `${web}/public`, 'assets', 'packages/database/prisma', 'tests', 'docs']) {
  for await (const file of walk(directory)) {
    if (imageFile.test(file)) {
      const flag = /^apps\/web\/public\/flags\/([a-z0-9-]+\.svg)$/.exec(file)
      if (flag) {
        const vendored = await readFile(join(flagPackage, '..', 'flags/4x3', flag[1])).catch(() => null)
        if (!vendored || !vendored.equals(await readFile(file))) reject(file, '旗幟須與固定版本套件內容相符')
      } else reject(file, '發現未登錄的靜態圖檔。網站圖片應經媒體後台審核')
      continue
    }
    const extension = extname(file)
    if (!['.tsx', '.ts', '.css', '.mjs', '.js', '.json'].includes(extension)) continue
    if (file === `${web}/public/fonts/noto.css`) continue
    const source = await readFile(file, 'utf8')
    if (externalFont.test(source)) reject(file, '發現外部字型資源')
    if (externalImage.test(source) || (file !== imageRenderer && /data:image\//i.test(source))) {
      reject(file, '發現未經審核的圖片 URL 或內嵌圖片')
    }
    if (/\bfont-serif\b|\bfont-\[|\bfont-\(family-name:/i.test(source)) reject(file, '使用既有的 sans 或 mono 字型 token')
    if (extension === '.css') {
      for (const match of source.matchAll(/(?:^|[;{])\s*(font-family|font)\s*:\s*([^;{}]+)/gim)) {
        if (file !== typography || match[1] !== 'font-family' || !['inherit', 'var(--type-sans)'].includes(match[2].trim())) {
          reject(file, '僅能使用 typography.css 定義的字型繼承與 token')
        }
      }
      if (file === typography) {
        for (const match of source.matchAll(/--type-(?:cjk|sans|mono|emoji)\s*:\s*([^;{}]+)/g)) {
          const value = match[1].trim()
          const allowed = [
            '"Noto Sans TC Variable"', '"Noto Sans KR Variable"', '"Noto Sans JP Variable"',
            '"Noto Sans Variable", var(--type-cjk), var(--type-emoji), system-ui, sans-serif',
            '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"',
            'ui-monospace, monospace',
          ]
          if (!allowed.includes(value)) reject(file, '發現未登錄的字族')
        }
      }
      if (/@font-face\b/i.test(source)) reject(file, '字型宣告須由固定版本的套件產生')
      if (/(?:url\(\s*['"]?|@import\s+['"])(?:\/\/|https?:)/i.test(source)) reject(file, 'CSS 不得直接載入外部圖片或字型')
    }
    if (extension === '.tsx' && file.startsWith(`${web}/src/`)) auditJsx(file, source)
  }
}
for (const file of ['.gitignore', '.dockerignore']) {
  if (!/^assets\/archive\/?$/m.test(await readFile(file, 'utf8'))) reject(file, '封存圖檔目錄須排除')
}
if (failures.length) {
  for (const problem of failures) console.error(problem)
  process.exitCode = 1
} else console.log('字體、公開圖片、分享圖與範例素材的靜態規範檢查通過。')
