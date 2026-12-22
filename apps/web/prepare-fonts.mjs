import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const families = ['noto-sans', 'noto-sans-tc', 'noto-sans-kr', 'noto-sans-jp']
const output = new URL('./public/fonts/', import.meta.url)
const licenses = new URL('./public/licenses/', import.meta.url)

await Promise.all([mkdir(output, { recursive: true }), mkdir(licenses, { recursive: true })])
const styles = await Promise.all(families.map(async family => {
  const manifest = pathToFileURL(require.resolve(`@fontsource-variable/${family}/package.json`))
  const { version } = JSON.parse(await readFile(manifest, 'utf8'))
  const directory = `${family}-${version}`
  const destination = new URL(`${directory}/`, output)
  const stylesheet = await readFile(new URL('./index.css', manifest), 'utf8')
  const files = new Set([...stylesheet.matchAll(/url\(['"]?\.\/files\/([\w.-]+\.woff2)['"]?\)/g)].map(match => match[1]))
  if (!files.size) throw new Error(`無法讀取 ${family} 的 WOFF2 字型清單`)
  await mkdir(destination, { recursive: true })
  await Promise.all([
    ...[...files].map(file => cp(new URL(`./files/${file}`, manifest), new URL(file, destination))),
    cp(new URL('./LICENSE', manifest), new URL(`${directory}.txt`, licenses)),
  ])
  return stylesheet.replaceAll('./files/', `/fonts/${directory}/`)
}))
const cores = new URL('./fonts/', import.meta.url)
const coreVersion = 'core-sans-2.004'
const coreDestination = new URL(`${coreVersion}/`, output)
const coreFaces = JSON.parse(await readFile(new URL('core.json', cores), 'utf8'))
await mkdir(coreDestination, { recursive: true })
await Promise.all([
  ...coreFaces.map(({ file }) => cp(new URL(file, cores), new URL(file, coreDestination))),
  cp(new URL('OFL-Noto-Sans-CJK.txt', cores), new URL('noto-sans-cjk-core.txt', licenses)),
])
// 後宣告的常用子集只接管自身覆蓋的字元，其餘字形使用套件原有 Unicode 子集。
styles.push(...coreFaces.map(({ family, file, unicodeRange }) => `@font-face {
  font-family: "${family}";
  font-style: normal;
  font-display: swap;
  font-weight: 400 700;
  src: url("/fonts/${coreVersion}/${file}") format("woff2");
  unicode-range: ${unicodeRange};
}`))
await writeFile(new URL('noto.css', output), styles.join('\n'))
