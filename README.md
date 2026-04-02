# 🎯 Bulge

**Bulge** 是一個基於 Tanther 架構的智能執行環境，提供安全的 AI 代理執行、狀態管理和審批工作流。

> [!NOTE]
> Bulge 是 OpenClaw 的演進版本，基於 Tanther 核心架構重構。

## 核心特性

- **🔒 安全執行**: 基於 Tanther 的 Guard Engine 提供執行前/後的安全檢查
- **📋 審批工作流**: 靈活的執行審批機制，支持多種審批策略
- **🔄 狀態管理**: 完整的命令生命週期管理，支持回滾和證據收集
- **🔌 插件架構**: 模塊化設計，易於擴展和集成
- **📡 多通道支持**: Discord, Telegram, Web UI 等多種交互通道

## 架構概覽

```
┌─────────────────────────────────────────────────────────────┐
│                        GNU (interact)                        │
│              CLI, TUI, Web UI, Interactive                   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                        GNU (auto)                            │
│              Automation, Maintenance, Scripts                │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                       Expansion                              │
│              Plugins, Extensions, Skills                     │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                      Function Layer                          │
│          Protocol Translation, Connectors, Ports             │
│   (exec-approvals, policy-evaluation, bulge-integration)  │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                        Core Layer                            │
│   Common Space, State Controller, Guard Engine, Receipts     │
│     (tanther/core - execution kernel, state authority)       │
└─────────────────────────────────────────────────────────────┘
```

## 快速開始

### 安裝

```bash
# 使用 npm
npm install -g bulge

# 或使用安裝腳本
curl -fsSL https://bulge.dev/install.sh | bash
```

### 配置

```bash
# 初始化配置
bulge init

# 設置 API 密鑰
bulge auth setup

# 啟動 Gateway
bulge gateway
```

## 使用指南

- [快速開始指南](docs/start/quickstart.md)
- [通道配置](docs/channels/)
- [工具使用](docs/tools/)
- [插件開發](docs/plugins/)

## 開發者文檔

- [API 參考](docs/reference/api.md)
- [插件 SDK](docs/plugins/sdk.md)
- [工具集成](docs/tools/integration.md)

## 貢獻

請參閱 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 許可證

[MIT](LICENSE)
