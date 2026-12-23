# 未來 GCP 遷移

票夾與照片隨 PostgreSQL 遷移。未來可把附件轉至私有 Cloud Storage，透過擁有者驗證後讀取。若改用 Cloud Run Jobs，應保留任務租約、逾期清理與本地模型。建立付費資源前需取得同意。

| 地端元件 | 目標服務 | 遷移工作 |
| --- | --- | --- |
| Next.js standalone | Cloud Run | 部署 Node 容器，配置公開 Origin、索引開關與 `/api/v1` 同源轉發 |
| Fastify API | Cloud Run | 維持健康探針、配置公開 Origin、Secret Manager 與 TLS |
| PostgreSQL | Cloud SQL | 驗證備份可還原後遷移，Migration 使用一次性工作執行 |
| Worker | Cloud Run Jobs | 以可重入的批次模式執行經審核的 Source Adapter |
| Scheduler | Cloud Scheduler | 呼叫有服務帳號授權的批次工作 |
| LocalStorageProvider | Cloud Storage | 實作相同 StorageProvider 介面，逐步遷移物件 |
| Docker Images | Artifact Registry | 建置原生的多架構發佈映像並保存版本 |
| 手動容器建置 | Cloud Build | 執行型別檢查、Lint、單元測試、端對端與分環境部署 |

切換 API 至多個實例時需規劃共享 Rate Limit。資料庫工作階段可跨 API 容器使用。第一階段使用 Docker Compose，GCP 資源尚未建立。
