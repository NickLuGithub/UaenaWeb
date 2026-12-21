import { publicOrigin } from '../../lib/deployment'

export const dynamic = 'force-dynamic'

export function GET() {
  publicOrigin()
  return new Response('OK\n')
}
