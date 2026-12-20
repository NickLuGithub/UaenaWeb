# Mac 本機部署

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

開發版以 Vite 服務網頁並熱重載，API 透過 tsx 監看，使用相同 Gateway 與資料。首次準備 Linux 模組 Named Volume 後，日常編輯來源檔可直接 reload。變更依賴後，重建影像並更新對應開發模組 volume。端到端測試預設使用本機標準 Origin 和 DEMO 資料，並建立與刪除測試新聞。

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

正式主機設定獨立的 `.env.prod`，其中包含 `SITE_ADDRESS`（已解析至主機的主網域）、`PUBLIC_ORIGIN=https://主網域`、管理員帳密、資料庫密碼及 `SEED_DEMO=false`。使用專屬 Compose 專案名稱以隔離正式資料。Caddy 需要到訪的 TCP 80／443 可用。

```sh
docker compose -p uaena-hub-prod --env-file .env.prod -f compose.yml -f compose.prod.yml up -d --build
```

Docker Compose 2.17 會合併疊加檔的端口，因此正式疊加仍保留只有迴路位址的 8080 基底映射。使用正式域名的 Caddy 在 80／443 接收流量。

## 演唱會月曆

`/concerts` 預設開啟本月月曆，可用 `?view=list` 直接開啟列表，或使用 `?month=YYYY-MM` 分享指定月份。切換檢視時會保留現有篩選條件。旗幟由網站提供本機 SVG。[flag-icons 7.9.0 授權](https://github.com/lipis/flag-icons/blob/v7.9.0/LICENSE)
