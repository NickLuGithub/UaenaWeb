# Mac 本機部署

票夾與 OCR 隨一般啟動流程套用遷移。既有管理員可直接使用 /wallet。建立一般會員時，在忽略的 .env 暫時設定 MEMBER_EMAIL 與至少 16 字元的 MEMBER_PASSWORD，執行下列指令後移除這兩項。既有帳號不會被改密碼或角色。

```sh
docker compose up -d --build
docker compose --profile member run --rm member
docker compose ps ocr-worker
```

OCR_ENABLED=false 可暫停新任務。調整 OCR_TEMP_RETENTION_HOURS、OCR_JOB_TIMEOUT_SECONDS、OCR_MAX_ATTEMPTS、OCR_THRESHOLD、TICKET_MAX_UPLOAD_SIZE_MB 後重建相關容器。每個 Worker 並行數為一，可透過 Compose --scale ocr-worker=2 擴充。照片保存在 postgres-data，備份時視同私人票券。

## 啟動、停止與診斷

```sh
git --version
docker version
docker compose version
./scripts/init-local.sh
docker compose up -d --build
docker compose ps -a
docker compose logs migrate
curl -fsS http://localhost:8080/health/ready
docker compose down
```

Gateway 綁定 `127.0.0.1:8080`。請使用 `http://localhost:8080`，因管理頁會驗證 Origin。若 Docker 回報連接埠已占用，在 `.env` 同時更新 `GATEWAY_PORT=8180` 與 `PUBLIC_ORIGIN=http://localhost:8180`，然後重試。檢查既有占用可用 `lsof -nP -iTCP:8080 -sTCP:LISTEN`。停止指令保留 PostgreSQL 資料。移除 Named Volume 會刪除資料庫。

`ADMIN_EMAIL` 和 `ADMIN_PASSWORD` 在第一次 Migration 容器執行時建立帳號。手動設定時，密碼至少 16 字元，資料庫密碼可使用初始化腳本產生的十六進位格式以直接放入連線網址。環境檔留在專案本機並限制讀取權限。

## 開發與測試

```sh
docker compose -f compose.yml -f compose.dev.yml up -d --build
docker compose --profile test run --rm --build check
docker compose --profile test run --rm --build e2e
```

開發版以 Next.js 提供熱重載，API 透過 tsx 監看，使用相同 Gateway 與資料。變更依賴後重建容器。若 API 開發容器既有 Linux 模組 volume 仍包含舊依賴，更新對應的開發模組 volume。端到端測試預設在 Compose 網路內使用 `http://localhost:8080` 與 DEMO 種子，並在驗收後刪除測試資料。

實際驗證 YouTube 時，到 `/fan-chant` 選 `Love wins all` 後在官方播放器按播放，觀察第一段亮起、暫停後停留、點列表跳轉及版本切換。如果影片權限、網路或瀏覽器攔截阻止播放，仍可用 Playwright 的 IFrame API 替身驗證事件、實際時間取樣和跳轉邏輯。

## 選用背景服務

```sh
docker compose --profile worker --profile scheduler up -d --build worker scheduler
docker compose logs worker scheduler
docker compose stop worker scheduler
```

Worker 會檢查啟用來源，Scheduler 每小時清理過期工作階段。自動採集需先接入經審核的 Source Adapter。

## 備份與還原

```sh
docker compose --profile backup run --rm backup
BACKUP_FILE=backups/uaena-YYYYMMDDTHHMMSSZ.dump
docker compose exec -T db pg_restore --list < "$BACKUP_FILE"
```

備份容器將壓縮的 PostgreSQL dump 寫入專案 `backups/`。其中含管理員雜湊和稽核資料，請限制讀取權限。

建議先在同一資料庫容器建立一個空的驗證資料庫，還原後確認筆數和 Schema。把上方的 BACKUP_FILE 設為實際備份檔。

```sh
docker compose exec -T db createdb -U uaena uaena_restore
docker compose exec -T db pg_restore --exit-on-error --no-owner -U uaena -d uaena_restore < "$BACKUP_FILE"
docker compose exec -T db psql -U uaena -d uaena_restore -c 'SELECT count(*) FROM "News";'
```

替換現用資料庫需要安排停機。先停止 `gateway web api worker scheduler`，備份現況並驗證目標。確認後，對現用資料庫使用 `pg_restore --exit-on-error --single-transaction --clean --if-exists --no-owner`，然後重新執行 Compose 啟動及健康檢查。正式環境應依復原時間及備份保留需求另行演練。

## 正式 HTTPS 疊加檔

正式主機設定獨立的 `.env.prod`，其中包含 `SITE_ADDRESS`（已解析至主機的主網域）、`PUBLIC_ORIGIN=https://主網域`、管理員帳密、資料庫密碼及 `SEED_DEMO=false`。準備接受搜尋索引時設定 `SITE_INDEXABLE=true`。這些設定在容器啟動時讀取，正式 Canonical、分享圖網址及 Sitemap 皆使用 `PUBLIC_ORIGIN`。使用專屬 Compose 專案名稱以隔離正式資料。Caddy 需要到訪的 TCP 80／443 可用。

```sh
docker compose -p uaena-hub-prod --env-file .env.prod -f compose.yml -f compose.prod.yml up -d --build
```

Docker Compose 2.17 會合併疊加檔的端口，因此正式疊加仍保留只有迴路位址的 8080 基底映射。使用正式域名的 Caddy 在 80／443 接收流量。

## SEO 驗收

透過 Gateway 檢查實際回應。下方詳情網址可從本機公開列表或 `/api/v1/concerts` 取得。

```sh
curl -fsS http://localhost:8080/news
curl -fsS -A 'facebookexternalhit/1.1' http://localhost:8080/news/tour-guide-demo
curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:8080/news/seo-missing
curl -si http://localhost:8080/admin
curl -fsS http://localhost:8080/sitemap.xml
curl -fsS http://localhost:8080/robots.txt
```

本機與開發預設回傳 `noindex`，Sitemap 為空。驗證正式索引模式時，建立專用 Compose 專案與隔離資料庫。測試服務的 `SEO_EXPECT_ORIGIN` 應與 web 容器的 HTTPS `PUBLIC_ORIGIN` 一致，web 同時設 `SITE_INDEXABLE=true`。此驗收會建立暫時性發布資料，請將 Gateway 綁定迴路位址。確認 Sitemap 只列所設定的 HTTPS 網域，並依發布、修改及下架即時更新。

從舊版切換前保留既有前端映像及對應版本的 Compose／Caddy 設定。回復時一併使用該版本的前端映像與設定，保留 PostgreSQL 資料 volume。

## 演唱會月曆

`/concerts` 預設開啟本月月曆，可用 `?view=list` 直接開啟列表，或使用 `?month=YYYY-MM` 分享指定月份。切換檢視時會保留現有篩選條件。旗幟由網站提供本機 SVG。[flag-icons 7.9.0 授權](https://github.com/lipis/flag-icons/blob/v7.9.0/LICENSE)

## 媒體保存與驗收

API 將圖片寫入具名 volume `media-data`，PostgreSQL volume 保留授權、審核與位置資料。重建 API、一般停止及重啟均保留兩個 volume。備份及還原需一併保留媒體 volume 和 PostgreSQL dump。預設備份服務只匯出 PostgreSQL。

含上傳測試的驗收使用隔離的 Compose 專案，會留下停用的小型測試圖。以下指令以本機預設 `PUBLIC_ORIGIN=http://localhost:8080` 為例。測試容器與 Gateway 共用網路，主機映射另用 8180。

```sh
GATEWAY_PORT=8180 SEED_DEMO=true docker compose -p uaena-media-validation up -d --build
GATEWAY_PORT=8180 docker compose -p uaena-media-validation --profile test run --rm --build -e MEDIA_E2E=1 e2e
GATEWAY_PORT=8180 docker compose -p uaena-media-validation up -d --no-deps --force-recreate api
GATEWAY_PORT=8180 docker compose -p uaena-media-validation --profile test run --rm -e MEDIA_PERSISTENCE=1 e2e pnpm exec playwright test tests/media.spec.ts
GATEWAY_PORT=8180 docker compose -p uaena-media-validation down
```
