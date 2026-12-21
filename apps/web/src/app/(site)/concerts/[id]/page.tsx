import { notFound } from 'next/navigation'
import { BackLink } from '../../../../components/common'
import { ConcertDetails } from '../../../../components/concerts/concert-details'
import { getConcert } from '../../../../lib/public-data'
import { concertDescription, pageMetadata } from '../../../../lib/seo'
import { concertEvent, JsonLd } from '../../../../lib/structured-data'

type Props = { params: Promise<{ id: string }> }

async function publishedConcert(params: Props['params']) {
  const item = await getConcert((await params).id)
  if (!item) notFound()
  return item
}

export async function generateMetadata({ params }: Props) {
  const item = await publishedConcert(params)
  return pageMetadata({
    title: item.title, description: concertDescription(item), path: `/concerts/${item.id}`,
    noindex: item.isDemo || item.tour.isDemo, image: `/concerts/${item.id}/og-image`,
  })
}

export default async function ConcertPage({ params }: Props) {
  const item = await publishedConcert(params)
  return <div className="container interior narrow">
    <BackLink to="/concerts">返回巡迴演唱會</BackLink>
    {!item.isDemo && !item.tour.isDemo && <JsonLd value={concertEvent(item, `/concerts/${item.id}`)} />}
    <ConcertDetails item={item} now={Date.now()} />
  </div>
}
