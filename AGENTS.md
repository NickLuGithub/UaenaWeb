# UAENA HUB 專案作業指引

- 以繁體中文撰寫介面與專案文件。
- 在 Docker Linux 容器內執行應用程式、Prisma、pnpm 和測試。依賴變更時更新並保留 `pnpm-lock.yaml`。
- 將敏感設定放在 Git 忽略的 `.env`。避免印出帳密或工作階段識別值。
- 公開 API 使用同源的 `/api/v1`。管理寫入需通過伺服器端角色授權、Origin 和 CSRF 驗證，並記錄操作。
- 已確定的時間點以 UTC 儲存，活動另保留 IANA 時區。未知時間保留空值，示範場次明確標記。
- 應援段落使用毫秒整數，以 YouTube 的實際播放時間為準。檢查官方播放器控制功能與卸載時的清理。
- 新增正式內容前核對原始來源及授權。公開展示的範例內容標記為 DEMO。
- 使用 [本機部署文件](docs/DEPLOY_LOCAL.md) 的指令驗證修改，並更新 [任務清單](docs/TASKS.md)。

## 強制設計與素材規範

- 全站使用同源、自行託管、固定版本與開放授權的 Noto Sans WOFF2。繁體中文使用 Noto Sans TC，韓文使用 Noto Sans KR，日文使用 Noto Sans JP，拉丁字母與數字使用 Noto Sans，Emoji 由作業系統提供。根語言為 `zh-TW`，內容依語言標記 `lang`。所有頁面、表單、日曆、彈出視窗、Portal 與後台均沿用共用 Typography tokens。日期、倒數、票價與數值採用等寬數字，保留瀏覽器縮放能力並驗證多語系、行動版與跨引擎顯示。字型由 Docker Web Image 提供，禁止任意引入其他字體或外部字型 CDN。見 [設計系統](docs/DESIGN_SYSTEM.md)。
- 全站、後台、Open Graph、DEMO、Seed 與測試禁止 AI 生成或模仿真實藝人肖像、AI 換臉／生成人物合成／重繪、假冒官方素材及來源不明或未確認權利的照片。使用者提供的藝人照片須先取得其同意，才可進行符合本規範的生成式編修。所有受管理的媒體須保留來源、原始網址、攝影者、權利人、授權證明與範圍、署名、AI 標記、審核及配置紀錄，由管理員人工確認後才能公開。正式頁面透過共用 MediaImage 呈現。有圖與無圖都需保持介面完整，缺圖使用文字、CSS、唱片圖示或授權旗幟。見 [媒體政策](docs/MEDIA_POLICY.md)。
- 維持韓系、優雅、簡潔的風格與薰衣草紫、奶油白、霧粉色、深夜紫配色。新增頁面應沿用共用元件、配色、字級及主題，支援 RWD、淺色與深色模式。見 [前端開發指引](docs/FRONTEND_GUIDELINES.md)。
- 延續 Docker Compose 與地端優先架構。靜態資源打包至 Web Image，媒體上傳使用持久資料卷或相容的 Storage Provider。重建容器須保留資料。保留 GCP 遷移能力，建立付費雲端資源前須取得使用者同意。見 [架構](docs/ARCHITECTURE.md)。

## AI Agent 強制工作流程

1. 開工前閱讀本檔及 [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)、[MEDIA_POLICY.md](docs/MEDIA_POLICY.md)。
2. 檢查既有共用元件、設計 tokens、靜態資源與媒體審核流程，確認修改符合現有架構。
3. 在 Linux 容器執行相關測試與設計規範檢查。涉及字體時檢查 Chromium、Firefox、WebKit，回報未在實體裝置驗證的環境。涉及媒體時核對來源紀錄、人工審核與配置權限。
4. 若需求與現行規範衝突，先說明衝突並取得使用者確認，才能調整相關規範。

## 個人票夾與 OCR 永久規則

1. 個人票夾資料預設私人；所有票券及附件資料存取均須在伺服器端驗證擁有者。
2. 禁止公開入場條碼及敏感票券資訊，亦不得未經授權將票券圖片傳送至外部 AI 或 OCR 服務。
3. OCR 必須由獨立的非同步背景任務處理，辨識結果須經使用者確認後才能建立票券。
4. 新增售票平台透過 Ticket Parser Adapter 擴充；新增 OCR 引擎透過 OCR Provider Interface 擴充。
5. 金額必須保留原始幣別，不得錯誤跨幣別加總。
6. 禁止使用 AI 生成藝人圖片或偽造官方票券素材；全站遵循既有 Typography 與 Design System。
7. 維持全容器化及地端優先原則。
