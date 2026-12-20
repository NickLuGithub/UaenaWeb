# IU 內容匯入紀錄

2026 年 12 月 20 日透過現行 Docker Compose 網站的管理 API 寫入。管理 API 使用既有 IU 藝人關聯，46 筆新增與更新均核對到對應的操作紀錄。重跑共比對 90 筆資料，全部一致並跳過。

| 資料 | 新增 | 更新 | 跳過 | 待審核 |
| --- | ---: | ---: | ---: | ---: |
| 來源 | 2 | 0 | 1 | 0 |
| 新聞 | 3 | 0 | 0 | 0 |
| 巡演 | 0 | 0 | 1 | 0 |
| 場館 | 0 | 0 | 10 | 0 |
| 場次 | 0 | 0 | 19 | 0 |
| 售票階段 | 0 | 4 | 10 | 0 |
| 專輯 | 10 | 0 | 2 | 0 |
| 歌曲 | 16 | 0 | 1 | 12 |
| 官方影片 | 6 | 0 | 0 | 0 |
| 應援影片版本 | 5 | 0 | 0 | 0 |
| **合計** | **42** | **4** | **44** | **12** |

待審核 12 筆均計入新增歌曲。資料衝突、寫入失敗及回讀失敗各 0 筆。4 筆售票更新是曼谷與布拉干各兩場的已結束會員預售。公開 API 及瀏覽器皆驗證下列 27 個頁面，包含場次的場館時區、預售狀態與各應援頁的官方影片連結。[曼谷主辦公告](https://x.com/YJPARTNERS/status/2132460669710811512)、[布拉干主辦公告](https://pulpliveworld.com/Shows/303)

## 已發布新聞

- [IU 2027 世界巡演首波場次](http://localhost:8080/news/iu-2027-a-known-person-tour)
- [高雄場開演及售票](http://localhost:8080/news/iu-2027-kaohsiung-ticketing)
- [布拉干場演出及購票管道](http://localhost:8080/news/iu-2027-bulacan-ticketing)

新聞為根據公告撰寫的繁體中文摘要。新聞的發布時間是本站實際上架時間，原始公告網址獨立保留。[新聞與來源資料](iu-2027-news.json)

## 已發布場次

| 城市 | 場次 |
| --- | --- |
| 曼谷 | [1 月 16 日](http://localhost:8080/concerts/061fe507-f87b-4cb0-b9ad-132fd8677c59)、[1 月 17 日](http://localhost:8080/concerts/d6a1e84d-ad17-4edb-8414-fbbbe0d072f9) |
| 布拉干 | [1 月 30 日](http://localhost:8080/concerts/567ea9a4-07e5-432c-9f73-e33e4aa8f743)、[1 月 31 日](http://localhost:8080/concerts/10830fe0-5816-478c-a0f0-3d2f82ed200b) |
| 高雄 | [2 月 13 日](http://localhost:8080/concerts/9b826af3-5cb2-40e2-8ca5-f5db27c43255)、[2 月 14 日](http://localhost:8080/concerts/dad683f9-376c-4c9a-bbcf-ab283e62e8bc) |
| 雪梨 | [2 月 27 日](http://localhost:8080/concerts/b8502258-7793-4a15-a253-4372c845c0a7) |
| 新加坡 | [3 月 6 日](http://localhost:8080/concerts/e179aa2b-3862-41b8-a093-23451b05d971)、[3 月 7 日](http://localhost:8080/concerts/1e9e8e54-7145-4399-89af-6eabb748468e) |
| 吉隆坡 | [3 月 27 日](http://localhost:8080/concerts/50a7600d-d930-4ac1-bd3b-40d730ba796b)、[3 月 28 日](http://localhost:8080/concerts/abaed99f-2dcc-4ca9-990a-26218ff13493) |
| 東京 | [4 月 7 日](http://localhost:8080/concerts/1dd23e7d-7939-4984-b396-271dcadc0384)、[4 月 8 日](http://localhost:8080/concerts/186c5135-4fa1-4b25-8c32-617123b51c7a) |
| 臺北 | [4 月 17 日](http://localhost:8080/concerts/66659744-0d77-4505-a0e7-c2eef88399a0)、[4 月 18 日](http://localhost:8080/concerts/a92a88a8-40ff-40ba-bf55-4aa6cc6ff7eb) |
| 香港 | [4 月 24 日](http://localhost:8080/concerts/ce9f4782-99e9-4bc7-bf84-a77805c26f36)、[4 月 25 日](http://localhost:8080/concerts/b14c86c2-3aa2-4d14-9961-caea24c4eaf6) |
| 雅加達 | [5 月 8 日](http://localhost:8080/concerts/929d7657-28d9-4e59-ae6c-00c71c78c440)、[5 月 9 日](http://localhost:8080/concerts/135ebaa4-94b0-4ff3-9009-019cf7cd8651) |

## 已發布應援頁

- [Blueming](http://localhost:8080/fan-chant/c687f132-a45d-436c-981c-f107d44e39d4)
- [LILAC](http://localhost:8080/fan-chant/cc089b42-b4fb-4e4f-8008-f13f94984dd9)
- [Shopper](http://localhost:8080/fan-chant/5b0021c6-c7fa-437c-b901-eb6d421180a6)
- [I stan U](http://localhost:8080/fan-chant/918f5c4d-def3-469c-aa0b-9e369c16bb53)
- [YOU&I，含 I&YOU 反向應援](http://localhost:8080/fan-chant/3e8d9830-5687-4f80-ab15-ef908fb1b06b)

5 個版本標示「僅影片」。〈Holssi〉的官方現場影片已入庫，歌曲仍待審核。歌詞連結保存在來源清單中，後台的歌曲模型沒有歌詞欄位。逐句文字及毫秒時間軸仍待授權和校對。來源只確定影片發布日期，影片的 `publishedAt` 保留空值。[應援與歌詞來源清單](iu-fanchant-catalog.md)

## 待補欄位

- 新加坡、東京、臺北、香港、雅加達共 10 場的開演時間保留空值，已核對的日期補入場館當地日期欄位。9 場已知開演時間使用 UTC，10 座場館保留 IANA 時區。[巡演原始資料](iu-2027-world-tour.json)
- 高雄票價、正式購票專頁、尚未公告的售票截止時間及入場規則，依各地官方後續更新。[高雄官方預售公告](https://berriz.in/en/iu/notice/2977)
- 另有 13 首歌的常規應援原帖待核對，包括已可公開觀看反向應援影片的〈YOU&I〉。12 筆待審核歌曲可在後台查看。此批入庫的資料均已通過必填欄位驗證。[後台歌曲](http://localhost:8080/admin/songs)、[應援來源清單](iu-fanchant-catalog.md)

## 重跑同一批資料

從專案根目錄執行。加上 `--plan` 可先比對，並列出預計異動。

```sh
docker compose --profile test run --rm --no-deps -T \
  --volume "$PWD/.env:/run/uaena-local.env:ro" \
  --volume "$PWD/docs:/workspace/docs:ro" \
  --volume "$PWD/scripts/import-iu-content.mjs:/workspace/scripts/import-iu-content.mjs:ro" \
  check node --env-file=/run/uaena-local.env scripts/import-iu-content.mjs
```

只補齊既有場次的純日期時，在上述指令最後加上 `--concert-dates`。加上 `--plan` 可先檢視預計寫入的筆數。
