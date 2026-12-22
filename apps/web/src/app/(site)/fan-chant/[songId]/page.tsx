import { notFound } from 'next/navigation'
import { artist } from '@uaena/shared'
import { Practice } from '../../../../views/practice'
import { getChants, getSong } from '../../../../lib/public-data'
import { pageMetadata } from '../../../../lib/seo'

type Props = { params: Promise<{ songId: string }> }

async function publishedSong(params: Props['params']) {
  const song = await getSong((await params).songId)
  if (!song) notFound()
  const versions = await getChants(song.id)
  if (!versions) notFound()
  return { song, versions: versions.items }
}

export async function generateMetadata({ params }: Props) {
  const { song, versions } = await publishedSong(params)
  const content = versions.length ? '查看已發布的應援版本，跟著影片練習。' : '查看歌曲資訊，目前等待應援版本發布。'
  return pageMetadata({
    title: `${song.title} 應援練習`, description: `${artist.name}〈${song.title}〉。${content}`,
    path: `/fan-chant/${song.id}`, image: `/fan-chant/${song.id}/og-image`, noindex: !versions.some(version => !version.isDemo),
  })
}

export default async function PracticePage({ params }: Props) {
  const { song, versions } = await publishedSong(params)
  return <Practice song={song} versions={versions} />
}
