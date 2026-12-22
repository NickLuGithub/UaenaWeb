// 只從文字本身判斷有明確書寫系統的片段。純漢字的語言由內容欄位決定。
const scriptRuns = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+|\p{Script=Hangul}+)/gu
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u
const hangul = /\p{Script=Hangul}/u

export function LanguageText({ text }: { text: string }) {
  if (!kana.test(text) && !hangul.test(text)) return text
  return text.split(scriptRuns).map((part, index) => {
    const lang = kana.test(part) ? 'ja' : hangul.test(part) ? 'ko' : undefined
    return lang ? <span lang={lang} key={index}>{part}</span> : part
  })
}
