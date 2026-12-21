# API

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
