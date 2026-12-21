# 架構

```mermaid
flowchart LR
  Browser[使用者瀏覽器] --> Gateway[Caddy Gateway]
  Gateway -->|公開與管理頁| Web[Next.js Node 容器]
  Gateway -->|REST 與健康檢查| API[Fastify]
  Web -->|公開資料的伺服器端讀取| API
  Browser -->|官方嵌入播放器| YouTube[YouTube IFrame API]
  API --> DB[(PostgreSQL)]
  Migrate[Prisma Migration 與 Seed] --> DB
  Worker[選用背景服務與排程] --> DB
  Backup[選用備份服務] --> DB
```

Caddy 是唯一公開入口。Gateway、Next.js 與 Fastify 使用前端網路。資料庫、API、Migration 及選用的資料處理服務共享隔離的資料網路。PostgreSQL 寫入 Named Volume。Migration 成功後 API 才開始服務，前端與 Gateway 透過後端就緒狀態協調啟動。

Next.js App Router 延用 React 元件、TanStack Query、Zustand、Lucide、Tailwind CSS 和 shadcn/ui Button。公開頁透過容器內的 Fastify 取得資料並渲染完整 HTML。TanStack Query 承接伺服器提供的首頁和列表資料，再由瀏覽器維持搜尋、月曆、篩選與每分鐘售票更新。主題和播放器偏好仍保存在瀏覽器。管理後台在用戶端向同源 `/api/v1` 查詢工作階段與資料。開發環境由 Next.js 與 tsx 監看來源目錄。

公開 HTML 使用逐請求 CSP nonce。公開資料在 SSR 時重新讀取，詳情與 Metadata 共用同次讀取，發布狀態每次由 API 核對。瀏覽器依 TanStack Query 的有效期間重用資料，Next.js 帶雜湊的靜態資源可長期快取。Sitemap、動態分享圖與詳情都反映當前發布狀態，分享圖在來源端以 `no-store` 回應。

細頁網址沿用新聞 slug、場次 UUID 及歌曲 UUID。Sitemap 收錄主要公開路由、正式已發布新聞和場次，以及有正式已發布版本的應援頁。示範內容、查詢篩選頁和後台採 `noindex`。場次以場館 IANA 時區產生 Event JSON-LD，日期已知且開演時間未定時保留純日期。新聞的 Article JSON-LD 使用本站發布、修改時間和原始來源。

分享圖使用本機 MIT 授權旗幟與 Debian 套件提供的 Noto Sans CJK 字型，授權隨容器放在 `/licenses/`。場次圖片引用同時具購票連結、已知開賣時間及公告佐證的售票資料。已整理的巡演資料依 [查核紀錄](iu-2027-world-tour.json) 比對場次和售票欄位。購票網址與場次公告為同一來源時，也可作為已公布時程的依據。分享圖呈現公告的開賣時間，實際餘票由售票平台提供。

管理員密碼使用 Node.js scrypt 與獨立隨機鹽值。Cookie 只保存不透明的工作階段權杖，資料庫保存其摘要及到期時間。管理 API 在讀取時檢查角色，寫入另檢查精確 Origin 與 CSRF 權杖。操作與稽核使用同筆資料庫交易。PostgreSQL 使用 Prisma 參數綁定。公開文字使用 React 一般文字節點呈現。正式 Caddy 送出來源受限的 CSP，正式 HTTPS 啟用 Secure Cookie。

YouTube 播放器回報狀態與 `getCurrentTime()`。固定間隔只取樣播放器時間，暫停時隨播放器狀態進行同步，緩衝期間凍結提示，跳轉呼叫 `seekTo()`。播放器與取樣計時器隨版本更換及元件卸載銷毀。[YouTube IFrame Player API 參考](https://developers.google.com/youtube/iframe_api_reference)

`SourceAdapter` 定義未來資料來源的取用契約。選用 worker 記錄啟用來源數，scheduler 清理已過期工作階段。 `StorageProvider` 定義寫入、讀取串流和刪除。地端實作透過暫存檔及 rename 交付完整檔案，日後可替換成物件儲存，不需改動內容模型。

## 首頁舞台素材

`apps/web/public/images/stage.jpg` 由內建 imagegen 產生，使用下列原始提示。

> Photorealistic editorial website hero background, wide 3:2 cropped to panoramic. An original conceptual K-pop concert stage for an unofficial IU fan site, no identifiable performer: on the far right third an anonymous tiny female singer silhouette from behind in a flowing ivory dress standing in a cone of pale violet light, surrounded by dreamy lilac and deep plum arena fog, pink delicate petals and confetti, and a dense galaxy of softly glowing violet and warm blush audience lightsticks along the lower edge. Dramatic architectural light beams and photographic grain. Left 52 percent very dark plum with soft haze and ample negative space for bright HTML title overlay. Lavender, dusky violet, pink and midnight. Premium real concert photography aesthetic, rich texture, restrained contrast, no letters, no logos, no border or mockup.
