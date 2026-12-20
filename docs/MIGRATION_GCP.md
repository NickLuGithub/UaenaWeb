# 未來 GCP 遷移

| 地端元件 | 目標服務 | 遷移工作 |
| --- | --- | --- |
| Vite 與 Nginx | Firebase Hosting 或 Cloud Run | 保留 SPA fallback 與 `/api/v1` 同源轉發 |
| Fastify API | Cloud Run | 維持健康探針、配置公開 Origin、Secret Manager 與 TLS |
| PostgreSQL | Cloud SQL | 驗證備份可還原後遷移，Migration 使用一次性工作執行 |
| Worker | Cloud Run Jobs | 以可重入的批次模式執行經審核的 Source Adapter |
| Scheduler | Cloud Scheduler | 呼叫有服務帳號授權的批次工作 |
| LocalStorageProvider | Cloud Storage | 實作相同 StorageProvider 介面，逐步遷移物件 |
| Docker Images | Artifact Registry | 建置原生的多架構發佈映像並保存版本 |
| 手動容器建置 | Cloud Build | 執行型別檢查、Lint、單元測試、端對端與分環境部署 |

切換 API 至多個實例時需規劃共享 Rate Limit。資料庫工作階段可跨 API 容器使用。第一階段使用 Docker Compose，GCP 資源尚未建立。
