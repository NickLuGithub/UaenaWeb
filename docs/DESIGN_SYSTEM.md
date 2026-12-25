# UAENA HUB 設計系統

私人票夾沿用共用主題、字型、旗幟與月曆日期工具。卡片須標示不可作為入場憑證。掃描時，瀏覽器以 Canvas 顯示可放大的本機裁切預覽。上傳後以授權 API 與 Canvas 顯示清晰、可放大的私人預覽。

沿用薰衣草紫、奶油白、霧粉色與深夜紫。色彩及淺色、深色主題定義於 `apps/web/src/style.css`。內容採用簡潔的新聞編輯與音樂播放器排版。相同的區塊在缺少圖片時，以文字、色彩、圖示與資訊層級維持原功能。

## Typography

| 用途 | 字型或權重 |
| --- | --- |
| 拉丁字母、一般數字 | Noto Sans Variable 5.3.1 |
| 繁體中文 | Noto Sans TC Variable 5.3.2 |
| 韓文 | Noto Sans KR Variable 5.3.2 |
| 日文 | Noto Sans JP Variable 5.3.2 |
| Emoji | Apple Color Emoji、Segoe UI Emoji、Noto Color Emoji，由作業系統提供 |
| 內文、標籤與按鈕 | 400、500 |
| 小節與頁首標題 | 600、700 |

四套網頁字型均由 [Fontsource](https://fontsource.org/) 封裝，採 [SIL Open Font License 1.1](https://openfontlicense.org/)。固定版號及套件完整性由 `apps/web/package.json`、`pnpm-lock.yaml` 保存。建置將各套件原始授權條款以版號保存至 `/licenses/`。

`apps/web/src/typography.css` 是介面排版 tokens 的來源：

- `--type-sans` 定義網頁字型、地區字形、Emoji 與備援。Tailwind 4 的 `font-sans` 對應此 token。
- `--type-mono` 保留給明確需對齊的原始碼片段，對應 Tailwind `font-mono`。一般介面、稽核識別值、日期、金額及時間使用 sans。
- `--type-note`、`--type-control`、`--type-body`、`--type-section`、`--type-page` 等 tokens 管理相對字級與響應式標題。
- `--type-regular`、`--type-medium`、`--type-semibold`、`--type-bold` 管理字重。`--type-leading*`、`--type-tracking*` 管理行高與字距。
- 使用 `tabular-nums` 呈現日期、倒數、時間、票價或其他數值欄位，並保留資料原本的時區、貨幣與格式。倒數數字保留固定最小字寬。

## 語言與字型載入

HTML 根語言為 `zh-TW`。已知的韓／日文名稱、原文與引用標記 `lang="ko"` 或 `lang="ja"`，羅馬拼音使用 `ko-Latn`。`LanguageText` 可標記帶假名與諺文的文字。純漢字的語言以來源欄位或內容編輯者的標記為準。中文翻譯與原文語言欄位各自處理。

Docker 建置複製並發布固定版本的 WOFF2 子集和供應商的 `@font-face`、`unicode-range` 規則。字型從同源 `/fonts/` 提供，版本化 WOFF2 使用 `font/woff2` 與一年不可變快取。使用 `font-display: swap`，首頁只預載拉丁 WOFF2，其他子集依實際字符與語言載入。常用介面子集來自 [Noto Sans CJK Sans2.004](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans/Variable/TTF/Subset)，依專案介面、種子及巡演常見文字萃取繁中與韓文 400–700 可變字重，檔名包含內容雜湊，授權檔隨附。完整 Fontsource 子集可處理其他字元，常用子集不影響文字涵蓋。CSP 字體來源限制為 `'self'`。Open Graph 是容器內產生的 PNG，沿用同系列 Noto Sans CJK 字型和授權標示。

表單、原生 Dialog 與 Portal 從文件根節點繼承字型。行動或窄螢幕的可編輯欄位至少 16px，保留縮放。第三方 iframe、系統控制項的外部介面與圖示依原實作。


## 更新常用子集

通常的應用建置直接讀取 `apps/web/fonts/` 內的子集、Unicode 範圍清單和授權。若需重新產製，使用下列 Linux 容器指令。來源由腳本固定在上游 Sans2.004 版。提交時保留 `core.json` 所指向的新檔案與授權。

```sh
docker run --rm -v "$PWD:/workspace" -w /workspace python:3.11-slim-bookworm \
  sh -ec 'pip install fonttools==4.58.0 Brotli==1.1.0 && python scripts/build-font-subsets.py'
```
