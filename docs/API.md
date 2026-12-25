# API

票夾端點共用前綴 `/api/v1/wallet`。需有效會員或管理員 Cookie。寫入帶 Origin 和 X-CSRF-Token。錯誤沿用全站格式。

| 方法 | 路徑 |
| --- | --- |
| GET、POST | /tickets |
| GET、PATCH、DELETE | /tickets/:id |
| GET | /statistics、/concerts |
| GET | /events/:id（帳號專屬行程與同場票券） |
| GET、POST | /ocr/jobs |
| GET | /ocr/jobs/:id、/ocr/jobs/:id/result、/ocr/jobs/:id/preview |
| POST | /ocr/jobs/:id/cancel、/ocr/jobs/:id/retry、/ocr/jobs/:id/confirm |
| GET、POST | /tickets/:id/attachments |
| GET、DELETE | /attachments/:id |

票券列表使用 page、limit。PATCH 送完整表單。照片 POST 直接送影像位元組與對應 Content-Type。建立任務回傳 202，輪詢直到任務完成或失敗。確認送校正後的完整表單，keepPhoto 預設 false。疑似重複回傳 409，使用者同意後才帶 allowDuplicate。

進度及結果端點以 `errorCode` 提供辨識狀況。`NEEDS_REVIEW` 時可為 `NO_TEXT`（未辨識到文字）或 `NO_FIELDS`（未能帶入欄位），仍可手動填寫並確認。`FAILED` 時可為 `TIMEOUT` 或 `OCR_FAILED`。

建立或確認票券會一併建立或關聯帳號行程。回應的 `userConcertId` 指向帳號專屬行程，`concertId` 是選填的公開場次關聯。時區未知時可用 `eventLocalTime` 讀取已保存的票面時分。OCR 預覽端點以 JPEG 回傳清晰裁切圖。

所有內容與登入端點使用 `/api/v1`。運作狀態端點位於 `/health/live` 與 `/health/ready`。在本機啟動後，[Swagger UI](http://localhost:8080/api/v1/docs/) 提供互動介面，[JSON 規格](http://localhost:8080/api/v1/docs/json) 可另行讀取。

| 方法與相對路徑 | 功能 |
| --- | --- |
| `GET /home` | 首頁精選資訊及最近的售票倒數 |
| `GET /news`、`GET /news/:slug` | 新聞列表與詳情。列表接受 `q`、`category` |
| `GET /concerts`、`GET /concerts/:id` | 巡演列表與場次詳情。列表接受 `country`、`city`、`tourId`、`q`、`saleStatus`、`month`、`schedule` |
| `GET /concert-filters`、`GET /concert-tours` | 已發布場次的國家、城市與巡演選項 |
| `GET /songs`、`GET /songs/:id` | 歌曲列表與詳情。列表接受 `q`、`albumId` |
| `GET /songs/:id/chants`、`GET /albums` | 已發布應援版本與公開專輯選項 |
| `GET /seo/urls` | Sitemap 使用的正式公開詳情路徑，以及可判定的內容更新時間 |
| `POST /auth/login` | 驗證電子郵件及密碼，回傳管理員與 CSRF 權杖 |
| `GET /auth/me` | 讀取目前管理員與 CSRF 權杖 |
| `POST /auth/logout` | 撤銷目前工作階段 |
| `GET /admin/:resource`、`GET /admin/:resource/:id` | 管理列表與明細 |
| `POST /admin/:resource` | 新增 |
| `PUT /admin/:resource/:id` | 上傳完整欄位以更新資料 |
| `DELETE /admin/:resource/:id` | 刪除 |
| `GET /admin/audit` | 操作紀錄 |

## 演唱會月曆查詢

`month=YYYY-MM` 依場館當地日期篩選。`schedule=undated` 查詢日期仍待公布的場次。兩個參數分開使用。列表與月曆共用國家、城市、巡演、關鍵字和售票狀態。關鍵字涵蓋場次標題、巡演名稱、城市及場館。

公開場次的 `calendarDate` 是實際要顯示的場館日期。已公布開演時間時由 `startsAt` 及場館時區換算。只公布日期時使用 `localDate`，格式為 `YYYY-MM-DD`。兩個欄位都缺少時，`calendarDate` 回傳 null。

場次詳情的售票紀錄可帶有 `announcementSource`，代表該售票時程有公告佐證。Sitemap 的公開路徑清單排除 DEMO、草稿與待審核內容。應援頁須有至少一個已發布的正式版本才列入。

`saleStatus` 可為 `UPCOMING`、`OPEN`、`ANNOUNCED`、`SOLD_OUT`、`CLOSED` 或 `POSTPONED`。整場狀態由售票階段和時段計算。有任何階段開賣時顯示售票中。已達公告開賣時間且缺少截止時間或明確販售狀態時，顯示已公布。

資源名稱為 `sources`、`news`、`tours`、`venues`、`concerts`、`tickets`、`albums`、`songs`、`videos`、`versions`、`cues`。欄位與預設值由 `packages/validation/src/index.ts` 定義。使用 UUID 連結資源。日期時間應附 UTC 或明確時差，未知值使用 null。

分頁列表回傳 `{ items, page, limit, total }`，預設每頁 12 筆，上限 50 筆。錯誤回傳 `{ error: { code, message, requestId } }`。常用狀態碼為 400（請求格式）、401（未登入或帳密錯誤）、403（權限或 CSRF）、404（資料不存在）、409（資料衝突）、422（領域驗證）、429（頻率限制）與 503（資料庫未就緒）。

登入須帶與 `PUBLIC_ORIGIN` 相同的 `Origin`。登出和管理寫入另需帶登入或 `/auth/me` 回傳的 `x-csrf-token`。瀏覽器同源工作階段由 HttpOnly Cookie 傳遞。

## 媒體

| 方法與相對路徑 | 功能 |
| --- | --- |
| `GET /media/:id/image` | 已核准且配置到公開位置的圖片。可用 `w=480`、`960`、`1920` 取得對應顯示版本 |
| `GET /admin/media`、`GET /admin/media/:id` | 分頁素材清單與包含配置位置的明細 |
| `POST /admin/media?name=檔名` | 以 `application/octet-stream` 上傳 JPEG、PNG 或 WebP，單檔上限 8 MiB。建立待審核紀錄 |
| `GET /admin/media/:id/image` | 管理員預覽各狀態的素材 |
| `PUT /admin/media/:id` | 更新來源、授權、分類與審核。核准時帶 `attested: true` 表示人工確認 |
| `PUT /admin/media/:id/hero`、`DELETE /admin/media/:id/hero` | 選取或移除首頁主視覺。裁切的 `desktopX`、`desktopY`、`mobileX`、`mobileY` 為 0–100 整數百分比 |
| `GET /admin/media-targets/:slot?q=標題` | 依標題搜尋可配置的新聞、場次或專輯 |
| `PUT /admin/media/:id/usage/:slot/:targetId`、`DELETE /admin/media/:id/usage/:slot/:targetId` | 配置素材或移除該配置。位置類型使用 `news`、`concerts`、`albums` |

公開資料包含圖片替代文字、來源與署名。檔案端點每次核對資料庫，並以 `Cache-Control: no-store` 回應。管理寫入沿用管理員、Origin、CSRF 與稽核機制。
