import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const config = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  transpilePackages: ['@uaena/shared', '@uaena/validation'],
  htmlLimitedBots: /.*/,
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/fonts/:release/:file.woff2',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        { key: 'Content-Type', value: 'font/woff2' },
      ],
    }]
  },
}

export default config
