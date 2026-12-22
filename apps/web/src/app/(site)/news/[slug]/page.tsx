import { LanguageText } from '../../../../components/language-text'
import { notFound } from 'next/navigation'
import { categories } from '@uaena/shared'
import { BackLink, Badge, External, LocalTime, PageTitle } from '../../../../components/common'
import { MediaImage } from '../../../../components/media-image'
import { getNews } from '../../../../lib/public-data'
import { pageMetadata } from '../../../../lib/seo'
import { JsonLd, newsArticle } from '../../../../lib/structured-data'

type Props = { params: Promise<{ slug: string }> }

async function publishedNews(params: Props['params']) {
  const item = await getNews((await params).slug)
  if (!item) notFound()
  return item
}

export async function generateMetadata({ params }: Props) {
  const item = await publishedNews(params)
  return pageMetadata({
    title: item.title, description: item.summary, path: `/news/${item.slug}`, article: true, noindex: item.isDemo,
    image: `/news/${item.slug}/og-image`,
  })
}

export default async function NewsPage({ params }: Props) {
  const item = await publishedNews(params)
  return <div className="container interior narrow"><BackLink to="/news">返回最新消息</BackLink>
    {!item.isDemo && <JsonLd value={newsArticle(item, `/news/${item.slug}`)} />}
    <article className="detail-panel editorial-article">
      <div className="item-meta"><Badge>{categories[item.category]}</Badge>{item.isDemo && <Badge kind="demo">DEMO</Badge>}</div>
      <PageTitle title={item.title}><LanguageText text={item.summary} /></PageTitle>
      <dl className="metadata-grid">
        <div><dt>發布時間</dt><dd><LocalTime instant={item.publishedAt} /></dd></div>
        <div><dt>更新時間</dt><dd><LocalTime instant={item.updatedAt} /></dd></div>
        <div><dt>原文語言</dt><dd>{new Intl.DisplayNames(['zh-TW'], { type: 'language' }).of(item.originalLanguage) ?? item.originalLanguage}</dd></div>
      </dl>
      <MediaImage asset={item.media} className="article-media" sizes="(max-width: 900px) 100vw, 850px" />
      <div className="article-body"><LanguageText text={item.body} /></div>
      <External href={item.sourceUrl}>原始來源 · <LanguageText text={item.source.name} /></External>
    </article>
  </div>
}
