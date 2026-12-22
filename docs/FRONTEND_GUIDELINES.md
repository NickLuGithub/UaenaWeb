# 前端開發指引

1. 開工前讀取 [AGENTS.md](../AGENTS.md)、[設計系統](DESIGN_SYSTEM.md) 與 [媒體政策](MEDIA_POLICY.md)，先檢查現有共用元件。
2. 在現有 Next.js App Router、React、TypeScript、Tailwind 4 與 shadcn/ui 架構下擴充。沿用共用表單、按鈕、頁首、月曆與圖片元件。
3. 在根節點統一設定字體。Portal 掛於同一份文件時自然繼承根節點，額外文件則須引入相同 typography tokens。不要在頁面、元件、Inline Style 或套件主題另外宣告字體。保留既有 YouTube 官方 IFrame 與原生控制項行為。
4. 核對翻譯與原文的 `lang`、手機表單字級、相對行高、日期與數值的等寬數字，以及正常的系統縮放。檢查桌面、平板、手機、淺色與深色模式的重排與裁切。
5. 新增畫面需同時檢查有圖與無圖。正式素材走 `MediaImage` 與媒體審核，測試使用合規的圖形或文字。修改靜態資源清單時，先補來源和授權紀錄。
6. 在 Linux Docker 完成型別、Lint、建置、測試與政策稽核。未測試的瀏覽器／實體裝置要如實記錄。若與現有政策衝突，先說明並取得使用者確認。

## Docker 與 CI/CD

主機維持既有 Compose 工具，字型和 Chromium、Firefox、WebKit 的相依程式均由容器提供。測試環境使用獨立 Compose 專案與具名資料卷。以下指令以已依本機文件初始化設定的環境為例。

```sh
docker compose --profile test run --rm --build check
docker compose --profile test run --rm --build e2e pnpm exec playwright test tests/typography.spec.ts
docker compose run --rm --build migrate pnpm --filter @uaena/database audit:media
```

第一條包含 `pnpm audit:design`。第三條應在已套用 Migration 的資料庫執行，檢查僅讀取已核准素材的欄位和操作紀錄。媒體上傳及停用的端到端驗收請在隔離專案啟用，指令見 [本機部署](DEPLOY_LOCAL.md)。
