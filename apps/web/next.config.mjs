import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const config = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  transpilePackages: ['@uaena/shared', '@uaena/validation'],
  htmlLimitedBots: /.*/,
  poweredByHeader: false,
}

export default config
