import { getSong } from '../../../../../lib/public-data'
import { shareImage } from '../../../../../lib/share-image'

export async function GET(_request: Request, { params }: { params: Promise<{ songId: string }> }) {
  const song = await getSong((await params).songId)
  if (!song) return new Response(null, { status: 404 })
  return shareImage({ title: song.title, label: '應援練習', detail: song.album?.title })
}
