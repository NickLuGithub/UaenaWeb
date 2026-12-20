# 架構

```mermaid
flowchart LR
  Browser[使用者瀏覽器] --> Gateway[Caddy Gateway]
  Gateway -->|公開與管理頁| Web[Nginx 靜態資源]
  Gateway -->|REST 與健康檢查| API[Fastify]
  Browser -->|官方嵌入播放器| YouTube[YouTube IFrame API]
  API --> DB[(PostgreSQL)]
  Migrate[Prisma Migration 與 Seed] --> DB
  Worker[選用背景服務與排程] --> DB
  Backup[選用備份服務] --> DB
```

Caddy 是唯一公開入口。Gateway、Nginx 與 API 使用前端網路。資料庫、API、Migration 及選用的資料處理服務共享隔離的資料網路。PostgreSQL 寫入 Named Volume。Migration 成功後 API 才開始服務，前端與 Gateway 透過後端就緒狀態協調啟動。

Vite 打包 React。前端使用 React Router、TanStack Query、Zustand、Motion、Lucide、Tailwind CSS 和 shadcn/ui Button 元件。資料請求使用相對路徑。開發疊加檔使用 Vite 與 tsx 監看來源目錄。原生依賴留在 Linux Named Volume。

管理員密碼使用 Node.js scrypt 與獨立隨機鹽值。Cookie 只保存不透明的工作階段權杖，資料庫保存其摘要及到期時間。管理 API 在讀取時檢查角色，寫入另檢查精確 Origin 與 CSRF 權杖。操作與稽核使用同筆資料庫交易。PostgreSQL 使用 Prisma 參數綁定。公開文字使用 React 一般文字節點呈現。正式 Caddy 送出來源受限的 CSP，正式 HTTPS 啟用 Secure Cookie。

YouTube 播放器回報狀態與 `getCurrentTime()`。固定間隔只取樣播放器時間，暫停時隨播放器狀態進行同步，緩衝期間凍結提示，跳轉呼叫 `seekTo()`。播放器與取樣計時器隨版本更換及元件卸載銷毀。[YouTube IFrame Player API 參考](https://developers.google.com/youtube/iframe_api_reference)

`SourceAdapter` 定義未來資料來源的取用契約。選用 worker 記錄啟用來源數，scheduler 清理已過期工作階段。 `StorageProvider` 定義寫入、讀取串流和刪除。地端實作透過暫存檔及 rename 交付完整檔案，日後可替換成物件儲存，不需改動內容模型。

## 首頁舞台素材

`apps/web/public/images/stage.jpg` 由內建 imagegen 產生，使用下列原始提示。

> Photorealistic editorial website hero background, wide 3:2 cropped to panoramic. An original conceptual K-pop concert stage for an unofficial IU fan site, no identifiable performer: on the far right third an anonymous tiny female singer silhouette from behind in a flowing ivory dress standing in a cone of pale violet light, surrounded by dreamy lilac and deep plum arena fog, pink delicate petals and confetti, and a dense galaxy of softly glowing violet and warm blush audience lightsticks along the lower edge. Dramatic architectural light beams and photographic grain. Left 52 percent very dark plum with soft haze and ample negative space for bright HTML title overlay. Lavender, dusky violet, pink and midnight. Premium real concert photography aesthetic, rich texture, restrained contrast, no letters, no logos, no border or mockup.
