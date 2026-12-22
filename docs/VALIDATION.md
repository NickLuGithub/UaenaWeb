# 第一階段驗收紀錄

驗收環境為 Apple Silicon Mac，Docker Engine 23.0.5、Docker Compose 2.17.3。應用容器使用 Linux ARM64。已查核 Node、PostgreSQL、Caddy、Nginx 基礎映像的 Linux ARM64／AMD64 manifest。AMD64 實機與正式 HTTPS 環境留待後續驗證。

| 項目 | 實際結果 |
| --- | --- |
| Docker 啟動 | PostgreSQL、API、Nginx、Caddy 皆健康。一次性 Migration 容器以 0 結束。API 和 Nginx 的容器 UID 分別為 1000 與 101 |
| Prisma 與種子 | 三個 Migration 生效。API 從 PostgreSQL 讀到 3 筆新聞、2 個示範場次及 2 首歌曲，地端管理員可登入 |
| Swagger | OpenAPI JSON 和 Swagger UI 均可由 Gateway 開啟，已確認瀏覽器能正常呈現文件 |
| TypeScript、Lint、Build | 全部通過。Rollup 保留 Zod 上游註解位置提示，建置成功退出 |
| Vitest | 7 項全數通過。涵蓋 IANA 時區與夏令時間、UTC 倒數、應援區段與偏移、驗證規則 |
| Playwright | 4 組全數通過。涵蓋公開資料搜尋與篩選、手機與平板版面、播放器替身的播放狀態與跳轉、管理 API 權限與 CSRF，以及新聞新增、編輯、下架與刪除 |
| 版面 | 1280 px 桌面、768 px 平板、390 px 手機的自動檢查無橫向溢位，已目視查看桌面與手機首頁截圖 |
| 真實 YouTube | 官方〈Love wins all〉嵌入播放器實際開始播放，並以回報的影片時間觸發應援提示 |
| 資料持久性 | 重啟 PostgreSQL 和 API 後，新聞 UUID 及稽核筆數一致 |
| 備份與還原 | 實際產生 PostgreSQL dump 並還原至暫用資料庫，還原後 3 筆新聞與原庫相符 |
| 開發與選用服務 | 開發 Gateway 上的 Vite WebSocket 熱更新保留頁面。Worker 已讀取啟用來源，Scheduler 已完成一次工作階段清理 |
| 套件稽核 | 正式依賴的 pnpm 稽核未查到已公告漏洞。完整稽核另有 2 筆中度公告位於開發用 TypeScript ESLint 的相依套件 |

## 重跑方式

```sh
docker compose --profile test run --rm --build check
docker compose --profile test run --rm --build e2e
docker compose --profile test run --rm --build e2e node tests/verify-youtube.mjs
```

真實播放結果取決於瀏覽器、地區、影片權限及網路。Playwright 套件內的替身測試可在 YouTube 暫時不可用時驗證同步、緩衝、錯誤與跳轉。示範內容保留 DEMO 標記，正式內容需要官方來源與授權。

## 演唱會月曆

- Docker 內 TypeScript、Lint、Build、Vitest 12 項及 Playwright 5 項全數通過。
- 用洛杉磯時區的 Chromium 驗證東京場依場館日期跨月。同日三場可展開、國旗可從本機載入，缺少有效代碼時顯示地球圖示。
- 驗證年月跳轉、返回今日、兩種檢視共用條件、場次詳情、日期待公布區，以及 1280、768、390、320 px 版面的橫向尺寸。已目視查看桌面與手機深色版面。
- Prisma 場館日期遷移已套用。公開 API 回傳 19 場正式場次，其中 10 場有獨立日期、開演時刻待公布。2027 年 3 月查詢回傳 4 場，暫用 DEMO 驗收資料已清理。

## Next.js 與搜尋索引驗收

驗收使用隔離的 Linux Compose 專案、獨立 PostgreSQL 資料卷與本機 Caddy 測試憑證。

| 項目 | 結果 |
| --- | --- |
| 建置與回歸 | 正式 Docker 映像、開發疊加檔、TypeScript、Lint、12 項 Vitest 與 7 項 Playwright 驗收通過。 |
| 原始 HTML | `curl` 取得公開頁正文、Metadata、Canonical、Open Graph、Twitter Card。未知路徑、無效識別值及下架詳情回傳 HTTP 404。 |
| 場次與分享圖 | 曼谷與新加坡抽查通過。曼谷 Event 的時間為 `2027-01-16T19:00:00+07:00`，新加坡保留純日期 `2027-03-06`。兩場與兩篇正式新聞各有不同的 1200 × 630 PNG。Playwright 核對旗幟確實出現在 PNG。 |
| Sitemap 與 robots | 正式模式包含 4 個主要頁面、19 場演出、3 篇新聞及 5 個應援頁，共 31 個 HTTPS 網址。測試資料由草稿到發布、修改、標為 DEMO 及下架，逐次核對 Sitemap、更新時間、詳情與圖片回應。 |
| 權限與測試環境 | 後台與非索引環境均有 `noindex`。既有角色授權、Origin、CSRF、管理寫入、登出及稽核測試通過。 |

## 全站視覺與媒體驗收

| 項目 | 結果 |
| --- | --- |
| Linux Docker | TypeScript、Lint、Next.js／Fastify 建置及 12 項 Vitest 通過 |
| Chromium | 9 項 Playwright 驗收分兩批通過。檢查桌面、平板、手機、深色模式、月曆與國旗、新聞搜尋和上下架、媒體審核、雙尺寸裁切及破圖退路 |
| 媒體權限 | 未登入、缺少 CSRF、Origin 不符、未人工確認、來源不明、AI 生成與授權證明缺漏均被拒絕。停用後公開圖檔回應 404，管理員仍可預覽 |
| 分享與索引 | 品牌 PNG、各頁 Metadata、正式 Canonical、Sitemap 更新及下架回應均通過 |
| 持久性 | 強制重建 API 容器後，資料庫中的停用素材與 volume 中的 WebP 均可讀取 |
| 既有資料 | 本機遷移前後均為 6 篇新聞、19 場演唱會、18 首歌、6 個應援版本及 14 筆售票紀錄 |
| 官方影片 | Chromium 實際播放〈Love wins all〉並觸發應援高亮；播放器替身另驗證暫停、緩衝、跳轉及錯誤 |
| 視覺抽查 | 已目視確認桌面淺色與手機深色首頁，原舞台圖網址回應 404 |

媒體稽核見 [素材清單與圖片規範](MEDIA_AUDIT.md)。上傳與容器重建的驗收指令見 [本機部署說明](DEPLOY_LOCAL.md)。

## 全站字體與設計政策驗收

### 字體與傳輸量

舊版首頁實測沒有 Web Font 請求。內文名稱包含未載入的 Inter，主視覺與標題額外指定 Georgia／宋體，品牌及倒數也有獨立字族設定。跨瀏覽器差異主要來自前述覆寫與各平台本機備援。Tailwind Preflight 已讓部分控制項繼承樣式，但未集中管理字族、各地區漢字及字級，月曆跳轉也使用 13 px 的控制項字級。

| 本機 Chromium 1280 × 800 首頁 | WOFF2 請求 | 字型本體下載量 |
| --- | ---: | ---: |
| 舊版（平台字型） | 0 | 0 B |
| 第一輪按 Unicode 分段（DEMO） | 16 | 852,792 B |
| 加入常用子集（相同 DEMO，Chromium） | 3 | 175,268 B |
| 加入常用子集（相同 DEMO，Firefox／WebKit） | 4 | 246,704 B |

首頁只預載拉丁 WOFF2。精簡版首頁使用拉丁、繁中及韓文子集，日文字型按日文內容載入。表格採瀏覽器 Resource Timing 的 `encodedBodySize`，不含 CSS、HTTP 標頭及 IFrame 內資源。Chromium 一般本機連線的 CLS 為 0；刻意暫緩 WOFF2 時，已透過 Chromium DevTools Protocol 觀察先繪製系統字形、再切換至 Noto Sans，該次 CLS 約 0.015。

### 跨引擎與政策稽核

- Docker Linux ARM64 的 Chromium、Firefox、WebKit 均通過字體驗收。覆蓋首頁、新聞列表與詳情、演唱會列表／月曆／詳情、動態應援練習、管理後台、登入與新增表單。檢查 1280、768、320 px、淺色及深色模式，並從 `FontFaceSet` 驗證繁中、英文、韓文、日文樣本實際載入。公開字型回應通過 MIME、CSP 及版本化快取檢查。
- 320 px 應援頁的播放器原先把最小高度換算成超出欄寬的尺寸，現已以可用欄寬呈現並保留最小高度。三引擎檢查確認頁面無橫向溢位。
- Docker 的靜態政策稽核、TypeScript、Lint、Build 及 12 項 Vitest 通過。在暫用容器加入外部圖片引用與任意字族後，靜態稽核如預期以非零狀態結束。本機資料庫已核准素材為 0 筆，唯讀稽核通過。
- 未使用 Windows、macOS Safari、iOS Safari 或 Android Chrome 實體裝置驗證。Linux WebKit 結果代表該 Playwright 引擎與測試尺寸。
- Playwright 共 12 項通過。一般回歸與三引擎字體驗收通過 10 項；隔離站切換正式索引設定並重建服務後，另補跑媒體持久性與正式索引兩項。原本的本機站只更新 Web 容器，Gateway 健康檢查與 WOFF2 回應皆成功。
