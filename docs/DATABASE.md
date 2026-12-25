# 資料庫

票夾金額用 Decimal，活動日期用 DATE，確定的時間點使用 UTC 並另存時區。已辨識的當地時分可獨立保存。附件 ID 與任務 ID 分別作為 PostgreSQL 私人二進位資料的儲存鍵。

```mermaid
erDiagram
  User ||--o{ UserTicket : owns
  User ||--o{ UserConcert : owns
  User ||--o{ OcrJob : submits
  UserConcert o|--o{ UserTicket : groups
  Concert o|--o{ UserConcert : links
  Concert o|--o{ UserTicket : links
  Artist o|--o{ UserTicket : links
  OcrJob ||--o| OcrResult : produces
  OcrJob o|--o| UserTicket : confirms
  UserTicket ||--o{ TicketAttachment : contains
```

遷移以既有票券資料回填帳號行程。票券與行程的複合外鍵包含帳號識別值，資料庫也會拒絕跨帳號關聯。

資料模型採用 UUID。主要索引涵蓋發布狀態、常用關聯、場館地區、影片發布時間及工作階段過期時間。關聯的資料仍被引用時，刪除由資料庫拒絕或依 Schema 級聯處理。影片刪除會移除其應援版本與提示，場次刪除會移除其售票階段。

```mermaid
erDiagram
    ARTIST ||--o{ NEWS_SOURCE : 維護
    ARTIST ||--o{ NEWS : 發布
    NEWS_SOURCE ||--o{ NEWS : 提供
    ARTIST ||--o{ TOUR : 舉辦
    ARTIST ||--o{ VENUE : 使用
    ARTIST ||--o{ CONCERT : 演出
    TOUR ||--o{ CONCERT : 包含
    VENUE ||--o{ CONCERT : 承辦
    CONCERT ||--o{ TICKET_SALE : 售票
    ARTIST ||--o{ ALBUM : 發行
    ARTIST ||--o{ SONG : 演唱
    ALBUM o|--o{ SONG : 收錄
    SONG ||--o{ SONG_VIDEO : 連結
    SONG_VIDEO ||--o{ CHANT_VERSION : 綁定
    CHANT_VERSION ||--o{ CHANT_CUE : 包含
    ROLE ||--o{ USER : 授權
    USER ||--o{ SESSION : 登入
    USER o|--o{ AUDIT_LOG : 操作
```

模型時刻使用 PostgreSQL `timestamptz(3)`，API 傳輸 ISO 8601 UTC。場館的 `timeZone` 儲存 IANA 時區。待確認欄位可為 null。應援以 `[startMs, endMs)` 表示毫秒區間，資料庫限制起訖，管理 API 以序列化交易拒絕重疊。票價以 Decimal 儲存並以字串回傳。

演唱會若只公布日期，使用 PostgreSQL `DATE` 欄位 `Concert.localDate`，開演時刻保留空值。管理後台填入開演時刻後，由 `startsAt` 與場館時區決定月曆日期。已核對的純日期可透過管理 API 匯入並留存操作紀錄。

`migrate` 會套用 `packages/database/prisma/migrations` 的版本。準備正式資料前設定 `SEED_DEMO=false` 並使用新資料庫。既有正式或示範資料由管理後台維護，修改 `SEED_DEMO` 不會執行刪除。使用者、訂閱、個人門票與歌單的未來擴充可引用 `User.id`、`Concert.id`、`Song.id` 與 `Artist.id`。

## 圖片素材

`MediaAsset` 保存檔名、私有儲存鍵、圖片尺寸、替代文字、來源、授權佐證、署名及人工審核紀錄。狀態有 `PENDING`、`APPROVED`、`REJECTED`、`DISABLED`。資料庫限制核准紀錄具備權利人、授權證明、適用範圍、署名、審核者與審核時間，並排除 AI 生成與未知來源。圖片內容及縮圖存於 `media-data` volume。

`HomeHero` 記錄單一主視覺及桌面、手機焦點。新聞、演唱會與專輯可以用選填外鍵關聯素材。遷移只新增資料表、索引及選填欄位，既有內容會沿用無照片模式。
