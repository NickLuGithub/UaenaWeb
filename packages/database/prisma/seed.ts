import { artist } from '@uaena/shared'
import { db } from '../src/index'

async function seed() {
  const profile = { slug: artist.slug, name: artist.name }
  const row = await db.artist.upsert({ where: { slug: artist.slug }, update: {}, create: profile })
  if (process.env.SEED_DEMO !== 'true') return
  await db.$transaction(async tx => {
    const artistId = row.id
    const claimed = await tx.artist.updateMany({
      where: { id: artistId, demoSeededAt: null },
      data: { demoSeededAt: new Date() }
    })
    if (claimed.count === 0) return
    const sourceUrl = artist.officialYouTube
    const source = await tx.newsSource.create({ data: { artistId, url: sourceUrl, name: '이지금 · IU Official' } })
    const mvUrl = 'https://www.youtube.com/watch?v=JleoAppaxi0'
    await tx.news.createMany({ data: [
      { slug: 'official-channel', title: '收藏 IU 官方 YouTube 頻道', summary: '收錄音樂錄影帶、幕後花絮與 IU TV 的官方頻道入口。', body: '可以透過 IU 官方頻道查看影片、發行內容及最新上傳。', category: 'OFFICIAL', sourceUrl },
      { slug: 'love-wins-all-mv', title: '重溫〈Love wins all〉官方 MV', summary: '在 IU 的官方 YouTube 頻道觀賞〈Love wins all〉音樂錄影帶。', body: '這篇示範文章收錄官方影片入口。影片內容與發布日期均以原始頁面為準。', category: 'MUSIC', sourceUrl: mvUrl },
      { slug: 'tour-guide-demo', title: '巡演資訊與售票閱讀指南', summary: '場次頁會分開顯示演出與售票階段，並提供所在地及你的本地時間。', body: '示範場次僅供體驗篩選及倒數。確認活動前請查閱主辦方的最新公告。', category: 'CONCERT', sourceUrl }
    ].map(entry => ({
      ...entry, category: entry.category as 'OFFICIAL' | 'MUSIC' | 'CONCERT', artistId, sourceId: source.id,
      originalLanguage: 'ko', status: 'PUBLISHED' as const, isDemo: true, publishedAt: new Date()
    })) })
    const tour = await tx.tour.create({ data: { artistId, title: 'UAENA 示範巡演', isDemo: true } })
    for (const location of [
      { name: '臺北示範場館', city: '臺北', country: 'TW', timeZone: 'Asia/Taipei' },
      { name: '首爾示範場館', city: '首爾', country: 'KR', timeZone: 'Asia/Seoul' }
    ]) {
      const venue = await tx.venue.create({ data: { ...location, artistId } })
      const tickets = location.country === 'TW' ? {
        create: [
          { name: '會員預售', startsAt: new Date(Date.now() + 4 * 86400000), status: 'ANNOUNCED' as const },
          { name: '一般售票', startsAt: new Date(Date.now() + 5 * 86400000), status: 'ANNOUNCED' as const }
        ]
      } : undefined
      await tx.concert.create({ data: {
        artistId, tourId: tour.id, venueId: venue.id, title: `${location.city}站`, status: 'PUBLISHED', isDemo: true,
        startsAt: location.country === 'TW' ? new Date(Date.now() + 30 * 86400000) : null, ticketSales: tickets
      } })
    }
    for (const data of [
      { album: 'The Winning', title: 'Love wins all', korean: null, youtubeId: 'JleoAppaxi0', date: '2024-01-23T15:00:00Z', extra: 'bANn_L22zE8' },
      { album: 'LILAC', title: 'LILAC', korean: '라일락', youtubeId: 'v7bnOxV4jAc', date: '2021-03-25T09:00:00Z', extra: null }
    ]) {
      const album = await tx.album.create({ data: { title: data.album, artistId } })
      const song = await tx.song.create({ data: { title: data.title, koreanTitle: data.korean, artistId, albumId: album.id, featured: true, status: 'PUBLISHED' } })
      const primary = await tx.songVideo.create({ data: { songId: song.id, youtubeId: data.youtubeId, title: `${data.title} · 官方 MV`, official: true, publishedAt: data.date ? new Date(data.date) : null } })
      const videos = [primary]
      if (data.extra) videos.push(await tx.songVideo.create({ data: { songId: song.id, youtubeId: data.extra, title: `${data.title} · 官方預告`, official: true, publishedAt: new Date('2024-01-22T15:00:00Z') } }))
      for (const [index, video] of videos.entries()) {
        await tx.chantVersion.create({ data: { songVideoId: video.id, name: index === 0 ? '原創應援練習' : '預告片短練習', status: 'PUBLISHED', isDemo: true, cues: { create: [
          { startMs: 2000, endMs: 4000, korean: '하나, 둘!', romanization: 'Hana, dul!', mandarin: '哈那、嘟！' },
          { startMs: 5800, endMs: 8300, korean: '우애나, 함께!', romanization: 'Uaena, hamkke!', mandarin: 'UAENA，喊給！' },
          { startMs: 10700, endMs: 13000, korean: '박수!', romanization: 'Baksu!', mandarin: '巴蘇！' }
        ] } } })
      }
    }
  })
}
seed().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
