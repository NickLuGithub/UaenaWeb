# UAENA HUB

以 IU 為主題的繁體中文非官方粉絲網站。公開站提供消息、巡演、售票倒數和同步應援練習，站務管理使用獨立的登入與內容編輯介面。

## 本機啟動

需要正在執行的 Docker Desktop、Docker Compose v2、Git 與 macOS 內建的 OpenSSL。應用程式與資料庫在 Linux 容器執行。

```sh
./scripts/init-local.sh
docker compose up -d --build
docker compose ps -a
```

| 入口 | 網址 |
| --- | --- |
| 公開網站 | [http://localhost:8080](http://localhost:8080) |
| 管理後台 | [http://localhost:8080/admin](http://localhost:8080/admin) |
| Swagger UI | [http://localhost:8080/api/v1/docs/](http://localhost:8080/api/v1/docs/) |
| 就緒檢查 | [http://localhost:8080/health/ready](http://localhost:8080/health/ready) |

初始化腳本在專案目錄建立權限為 `0600` 的 `.env`。管理員帳號與隨機密碼請在本機查看該檔案中的 `ADMIN_EMAIL`、`ADMIN_PASSWORD`。啟動時，`migrate` 先套用 Migration、載入種子，再初始化管理員。已有的管理員密碼會保留。

```sh
docker compose down
```

演唱會示範資料及應援提示都標記為 DEMO。首頁影片依本站收錄的官方影片發布時間排序。自動抓取與雲端部署留在後續階段。

圖片來源、下架紀錄及後台審核流程見 [媒體稽核](docs/MEDIA_AUDIT.md)。

[我的票夾](http://localhost:8080/wallet) 支援私人收藏、掃描、校正、統計與行程。見 [票夾](docs/TICKET_WALLET.md)、[OCR](docs/TICKET_OCR.md)、[安全](docs/TICKET_SECURITY.md) 和 [會員初始化](docs/DEPLOY_LOCAL.md)。

## 專案結構

| 路徑 | 用途 |
| --- | --- |
| `apps/web` | Next.js 公開站與 SEO、React 應援播放器與管理後台 |
| `apps/api` | Fastify REST API、身分驗證、Swagger |
| `apps/worker` | 資料來源介面、背景服務與工作階段清理 |
| `packages/database` | Prisma Schema、Migration、Seed |
| `packages/shared`、`packages/validation` | 共用資料型別、標籤與 Zod 驗證 |
| `packages/storage` | 儲存介面與本機檔案實作 |
| `infrastructure/gateway`、`infrastructure/backup`、`infrastructure/gcp` | 反向代理、備份、GCP 規劃 |
| `docs`、`tests` | 文件與容器化測試 |

## 開發與測試

```sh
docker compose -f compose.yml -f compose.dev.yml up -d --build
docker compose --profile test run --rm --build check
docker compose --profile test run --rm --build e2e
```

在測試預設本機模式前，確認 `PUBLIC_ORIGIN=http://localhost:8080` 且已啟用 DEMO 種子。Playwright 連接相同的 Gateway、API 與資料庫，播放器同步測試使用可控制的 YouTube IFrame API 介面。

閱讀 [本機部署與備份](docs/DEPLOY_LOCAL.md)、[產品規格](docs/PRD.md)、[架構](docs/ARCHITECTURE.md)、[資料庫](docs/DATABASE.md)、[API](docs/API.md)、[GCP 遷移](docs/MIGRATION_GCP.md) 及 [開發路線](docs/ROADMAP.md)。

實際測試結果與真實 YouTube 重驗指令見 [驗收紀錄](docs/VALIDATION.md)。

前端變更須遵守 [設計系統](docs/DESIGN_SYSTEM.md)、[媒體政策](docs/MEDIA_POLICY.md) 與 [前端開發指引](docs/FRONTEND_GUIDELINES.md)。字型和瀏覽器相依程式由 Docker 容器提供，`check` 也會執行設計政策稽核。開發代理的強制工作流程見 [AGENTS.md](AGENTS.md)。
