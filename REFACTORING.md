# Bulge 重構日誌

## 概述

本專案已從 **OpenClaw** 更名為 **Bulge**，並完成了核心架構的重構。

## 主要變更

### 1. 品牌重塑 (2024-04-01)

- 專案名稱從 `OpenClaw` 更名為 `Bulge`
- 保留 `OpenClaw` 作為歷史參考
- 所有文檔和配置已更新

### 2. Tanther 架構遷移 (已完成 90.6%)

#### Core 層 (21 個檔案)
- Common Space - 命令類型和狀態定義
- Guard Engine - 安全檢查引擎
- State Controller - 狀態管理
- Receipt/Evidence/Rollback - 證據和回滾
- Autoscript - 腳本編排

#### Function 層 (27 個檔案)
- Approval Manager - 審批管理
- Policy Evaluation - 策略評估
- Shell Command Analysis - 命令分析
- Safe Bin Policy - 安全執行策略
- OpenClaw Integration - 舊版集成適配

### 3. 架構分層

```
┌─────────────────────────────────────┐
│          GNU (interact)              │
│   CLI, TUI, Web UI                  │
├─────────────────────────────────────┤
│           GNU (auto)                 │
│   Automation, Scripts               │
├─────────────────────────────────────┤
│           Expansion                  │
│   Plugins, Skills                   │
├─────────────────────────────────────┤
│      Function Layer (27 files)       │
│   Protocol, Connectors              │
├─────────────────────────────────────┤
│        Core Layer (21 files)         │
│   Tanther Kernel                    │
└─────────────────────────────────────┘
```

### 4. 保留的組件

以下組件因 OpenClaw 特定集成需求保留在 `infra/` 層：

- `exec-approval-forwarder.ts` - 審批轉發器
- `exec-approval-reply.ts` - 審批回復處理
- `exec-host.ts` - 執行主機接口
- `exec-approval-session-target.ts` - 會話目標解析
- `exec-approval-surface.ts` - 審批表面狀態

### 5. 已刪除的設計文檔

- `docs/design/` - 設計文檔目錄
- `docs/refactor/` - 重構計劃文檔
- `docs/tanther-*` - Tanther 遷移相關文檔

### 6. 新增文檔

- `README.md` - 項目介紹
- `docs/reference/api.md` - API 參考
- `docs/plugins/sdk.md` - 插件 SDK 指南
- `docs/tools/integration.md` - 工具集成指南

## 開發狀態

- ✅ Core 層: 100% 完成
- ✅ Function 層: 100% 完成
- ✅ 架構驗證: 通過
- ⚠️  保留組件: 5 個 (OpenClaw 集成相關)

## 後續計劃

1. 完成剩餘 5 個 OpenClaw 集成組件的遷移
2. 更新測試套件
3. 發布 v1.0.0 正式版

## 參考

- [API 文檔](docs/reference/api.md)
- [插件開發](docs/plugins/sdk.md)
- [工具集成](docs/tools/integration.md)

## 品牌重命名詳情

### 文件和目錄變更

| 原名 | 新名 | 說明 |
|------|------|------|
| `openclaw.mjs` | `bulge.mjs` | CLI 入口文件 |
| `OPENCLAW_*` | `BULGE_*` | 環境變量前綴 |
| `openclaw:` | `bulge:` | Docker 鏡像標籤 |
| `app = "openclaw"` | `app = "bulge"` | Fly.io 應用名稱 |

### 更新的配置文件

- `package.json` - 包名稱和描述
- `docker-compose.yml` - 服務名稱
- `Dockerfile` - 鏡像元數據
- `docker-setup.sh` - 環境變量和鏡像名稱
- `fly.toml` / `fly.private.toml` - 應用配置
- `.env.example` - 環境變量示例
- `render.yaml` - 部署配置
- `pyproject.toml` - Python 項目配置
- `.github/workflows/*.yml` - CI/CD 工作流
- `apps/*/` - 移動應用配置
- `extensions/*/` - 擴展配置

### 使用方式

```bash
# 安裝
npm install -g bulge

# 使用 CLI
bulge init
bulge gateway
bulge plugin create my-plugin

# 環境變量
export BULGE_GATEWAY_TOKEN=your-token
export BULGE_HOME=/custom/path
```

### 注意事項

- 向後兼容：為了兼容性，某些內部常量（如 `OPENCLAW_HOME`）仍然有效
- 品牌名稱已全面更新為 **Bulge**
- 舊的 `openclaw` CLI 命令已遷移到 `bulge`
