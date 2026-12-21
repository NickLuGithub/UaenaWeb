import { getConcert } from '../../../../../lib/public-data'
import { concertShareText, shareImage } from '../../../../../lib/share-image'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const item = await getConcert((await params).id)
  if (!item) return new Response(null, { status: 404 })
  return shareImage(concertShareText(item))
}
