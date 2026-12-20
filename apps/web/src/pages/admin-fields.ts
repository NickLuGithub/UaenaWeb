import type { AdminResource } from '@uaena/validation'
import { categories, publicationLabels, ticketLabels } from '@uaena/shared'

type Field = {
  key: string; label: string; kind?: 'long' | 'url' | 'date' | 'utc' | 'number' | 'boolean' | 'tri' | 'select';
  required?: boolean; options?: Record<string, string>; reference?: AdminResource;
  initial?: string | number | boolean; hint?: string
}
const title = { key: 'title', label: '標題', required: true }
const status: Field = { key: 'status', label: '發布狀態', kind: 'select', options: publicationLabels, initial: 'DRAFT' }
const demo: Field = { key: 'isDemo', label: '標示為 DEMO', kind: 'boolean' }
const sourceUrl: Field = { key: 'sourceUrl', label: '原始來源網址', kind: 'url' }
const publishedAt: Field = { key: 'publishedAt', label: '發布時間（UTC）', kind: 'utc' }
const startsAt: Field = { key: 'startsAt', label: '開始時間（UTC）', kind: 'utc' }
const name = { key: 'name', label: '名稱', required: true }

export const adminConfig: Record<AdminResource, { label: string; fields: Field[] }> = {
  news: { label: '新聞', fields: [
    title, { key: 'slug', label: '網址代稱', required: true, hint: '小寫英數字，以連字號分隔' },
    { key: 'sourceId', label: '資料來源', required: true, reference: 'sources' },
    { ...sourceUrl, required: true }, { key: 'category', label: '分類', kind: 'select', initial: 'OFFICIAL', options: categories },
    { key: 'originalLanguage', label: '原文語言代碼', required: true, initial: 'ko' }, status, publishedAt, demo,
    { key: 'summary', label: '繁體中文摘要', kind: 'long', required: true },
    { key: 'body', label: '內文', kind: 'long', required: true }
  ] },
  concerts: { label: '演唱會', fields: [
    title, { key: 'tourId', label: '巡迴名稱', required: true, reference: 'tours' },
    { key: 'venueId', label: '場館', required: true, reference: 'venues' },
    startsAt, { key: 'localDate', label: '場館當地日期', kind: 'date', hint: '只公布日期時填寫。已有開演時間時，日期依場館時區換算。' },
    status, demo, sourceUrl,
    { key: 'realNameRequired', label: '是否採實名制', kind: 'tri' }, { key: 'rulesUrl', label: '官方規則網址', kind: 'url' }
  ] },
  tickets: { label: '售票階段', fields: [
    name, { key: 'concertId', label: '演唱會', required: true, reference: 'concerts' }, startsAt,
    { key: 'endsAt', label: '結束時間（UTC）', kind: 'utc' },
    { key: 'status', label: '販售狀態', kind: 'select', options: ticketLabels, initial: 'ANNOUNCED' },
    { key: 'platform', label: '售票平台' }, { key: 'url', label: '購票網址', kind: 'url' },
    { key: 'priceMin', label: '最低票價' }, { key: 'priceMax', label: '最高票價' }, { key: 'currency', label: 'ISO 幣別代碼', hint: '例如 TWD' }
  ] },
  tours: { label: '巡迴', fields: [title, sourceUrl, demo] },
  venues: { label: '場館', fields: [
    name, { key: 'city', label: '城市', required: true }, { key: 'country', label: '兩碼國家代碼', required: true, hint: '例如 TW' },
    { key: 'timeZone', label: 'IANA 時區', required: true, hint: '例如 Asia/Taipei' }
  ] },
  songs: { label: '歌曲', fields: [title, { key: 'koreanTitle', label: '韓文歌名' },
    { key: 'albumId', label: '專輯', reference: 'albums' }, status, { key: 'featured', label: '在首頁精選顯示', kind: 'boolean' }
  ] },
  albums: { label: '專輯', fields: [title] },
  videos: { label: 'YouTube 影片', fields: [
    title, { key: 'songId', label: '歌曲', required: true, reference: 'songs' },
    { key: 'youtubeId', label: 'YouTube Video ID', required: true, hint: '11 字元影片代碼' },
    publishedAt, { key: 'official', label: '官方影片', kind: 'boolean' }
  ] },
  versions: { label: '應援版本', fields: [
    name, { key: 'songVideoId', label: 'YouTube 影片', required: true, reference: 'videos' },
    status, { ...demo, initial: true }
  ] },
  cues: { label: '應援段落', fields: [
    { key: 'versionId', label: '應援版本', required: true, reference: 'versions' },
    { key: 'startMs', label: '開始毫秒', kind: 'number', required: true },
    { key: 'endMs', label: '結束毫秒', kind: 'number', required: true },
    { key: 'korean', label: '韓文', required: true }, { key: 'romanization', label: '羅馬拼音' }, { key: 'mandarin', label: '繁中空耳' }
  ] },
  sources: { label: '資料來源', fields: [name, { key: 'url', label: '來源網址', kind: 'url', required: true },
    { key: 'active', label: '使用中', kind: 'boolean', initial: true }
  ] },
}
