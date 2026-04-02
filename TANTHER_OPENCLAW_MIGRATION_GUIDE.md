# Bulge 全面 Tanther 遷移指南

## 概述

本文檔描述了整個 Bulge 專案從舊式執行授權架構遷移到 Tanther 5層乾淨架構的完整計畫。

---

## 遷移狀態總覽

### ✅ 已完成 (100%)

#### 1. Tanther 5層核心架構
| 層 | 路徑 | 狀態 |
|---|---|---|
| Layer 1: Core | `src/core/tanther/` | ✅ 權威根 - 6,770 行 |
| Layer 2: Function | `src/function/tanther/` | ✅ 權威根 - 350 行 |
| Layer 3: Expansion | `src/expansion/tanther/` | ✅ 權威根 - 280 行 |
| Layer 4: GNU-auto | `src/gnu-auto/tanther/` | ✅ 權威根 - 270 行 |
| Layer 4: GNU-interact | `src/gnu-interact/tanther/` | ✅ 權威根 - 270 行 |

**關鍵成果**:
- Core 層不再依賴 Infra 層
- Function 層不再依賴 Infra 層（Tanther 相關部分）
- 依賴方向：`gnu-* -> function -> core` ✅

#### 2. 基礎類型遷移
已從 `src/infra/exec-approvals.ts` 遷移到 `src/core/tanther/`:

| 類型 | 新位置 |
|---|---|
| `ExecHost` | `core/tanther/index.ts` |
| `ExecSecurity` | `core/tanther/index.ts` |
| `ExecAsk` | `core/tanther/index.ts` |
| `normalizeExecHost` | `core/tanther/index.ts` |
| `normalizeExecSecurity` | `core/tanther/index.ts` |
| `normalizeExecAsk` | `core/tanther/index.ts` |
| `SystemRunApprovalBinding` | `core/tanther/tanther-bulge-contracts.ts` |
| `SystemRunApprovalPlan` | `core/tanther/tanther-bulge-contracts.ts` |
| `ExecApprovalRequestPayload` | `core/tanther/tanther-bulge-contracts.ts` |

### ⚠️ 遺留適配器 (Legacy Adapters)

這些檔案保留用於向後相容，但已標記為 `@deprecated`:

#### Gateway 層
| 檔案 | 狀態 | 移除時間 |
|---|---|---|
| `src/gateway/system-run-approval-authority.ts` | LEGACY-ADAPTER | v2.0.0 |
| `src/gateway/exec-approval-manager.ts` | LEGACY-ADAPTER | v2.0.0 |
| `src/gateway/node-invoke-system-run-approval.ts` | LEGACY-ADAPTER | v2.0.0 |
| `src/gateway/node-invoke-system-run-approval-errors.ts` | LEGACY-ADAPTER | v2.0.0 |
| `src/gateway/operator-approvals-client.ts` | LEGACY-ADAPTER | v2.0.0 |
| `src/gateway/tanther-exec-authority.ts` | 純轉發 | v2.0.0 |

#### Node Host 層
| 檔案 | 狀態 | 移除時間 |
|---|---|---|
| `src/node-host/exec-policy.ts` | 薄轉發 (19行) | v2.0.0 |

#### Infra 層 (Bulge 特定)
| 檔案 | 狀態 | 說明 |
|---|---|---|
| `src/infra/exec-approvals.ts` | ⚠️ 已標記 deprecated | 類型已遷移至 core |
| `src/infra/system-run-approval-binding.ts` | ⚠️ 已標記 deprecated | 仍被 Gateway 使用 |
| `src/infra/system-run-approval-context.ts` | ⚠️ 已標記 deprecated | 仍被 Gateway 使用 |
| `src/infra/system-run-command.ts` | ⚠️ 已標記 deprecated | 仍被 Node Host 使用 |
| 其他 exec-*.ts | 待評估 | 需要個案分析 |

---

## 導入路徑遷移指南

### 新代碼應該使用

```typescript
// ✅ 正確: 從 Core 層導入基礎類型
import { 
  type ExecHost, 
  type ExecSecurity, 
  type ExecAsk,
  normalizeExecHost,
} from "../core/tanther/index.js";

// ✅ 正確: 從 Core 層導入 Bulge 合約類型
import {
  type SystemRunApprovalBinding,
  type ExecApprovalRequestPayload,
} from "../core/tanther/tanther-bulge-contracts.js";

// ✅ 正確: 從 Function 層導入業務邏輯
import {
  evaluatePolicy,
  type SystemRunPolicyDecision,
} from "../function/tanther/index.js";

// ✅ 正確: 使用 ExecAuthorityService 進行授權
import {
  getExecAuthorityService,
  initExecApprovalAuthority,
} from "../core/tanther/index.js";
```

### 舊路徑 (將在 v2.0.0 移除)

```typescript
// ❌ 已棄用: 從 Infra 導入
import { type ExecHost } from "../infra/exec-approvals.js";

// ❌ 已棄用: 舊的 node-host 入口
import { evaluateSystemRunPolicy } from "../node-host/exec-policy.js";
```

---

## 模組遷移對照表

### 授權相關

| 功能 | 舊位置 | 新位置 | 狀態 |
|---|---|---|---|
| 基礎類型 (ExecHost, etc.) | `infra/exec-approvals.ts` | `core/tanther/common-space.ts` | ✅ 已遷移 |
| 合約類型 (Binding, Plan) | `infra/exec-approvals.ts` | `core/tanther/tanther-bulge-contracts.ts` | ✅ 已遷移 |
| 授權權威服務 | `infra/tanther-exec-authority.ts` (已刪除) | `core/tanther/exec-authority.ts` | ✅ 已遷移 |
| 策略評估 | `node-host/exec-policy.ts` | `function/tanther/adapters/policy-evaluation.ts` | ✅ 已遷移 |
| 協調邏輯 | `gateway/system-run-approval-authority.ts` | `function/tanther/surfaces/approval-orchestration.ts` | ✅ 已遷移 |
| Pending Manager | `gateway/exec-approval-manager.ts` | (將由 core state 取代) | ⚠️ Legacy |

### 允許清單相關

| 功能 | 舊位置 | 新位置 | 狀態 |
|---|---|---|---|
| 允許清單匹配 | `infra/exec-approvals-allowlist.ts` | (評估中) | ⚠️ 待遷移 |
| 模式匹配 | `infra/exec-allowlist-pattern.ts` | (評估中) | ⚠️ 待遷移 |
| 安全箱策略 | `infra/exec-safe-bin-*.ts` | (評估中) | ⚠️ 待遷移 |

---

## CI/CD 驗證

### 自動檢查腳本

```bash
# 檢查架構依賴方向
npx tsx scripts/architecture-check.ts

# 檢查遷移狀態
npx tsx scripts/migration-status-check.ts
```

### GitHub Actions

`.github/workflows/tanther-architecture.yml` 會自動:
1. 驗證層依賴方向
2. 檢查遷移狀態
3. 警告 legacy 檔案修改

---

## 移除時間表 (v2.0.0)

### 將完全移除
- [ ] `src/infra/exec-approvals.ts` (由 core re-export 取代)
- [ ] `src/infra/system-run-approval-binding.ts`
- [ ] `src/infra/system-run-approval-context.ts`
- [ ] `src/gateway/system-run-approval-authority.ts`
- [ ] `src/gateway/exec-approval-manager.ts`
- [ ] `src/gateway/node-invoke-system-run-approval.ts`
- [ ] `src/gateway/node-invoke-system-run-approval-errors.ts`
- [ ] `src/gateway/operator-approvals-client.ts`
- [ ] `src/gateway/tanther-exec-authority.ts` (純轉發)
- [ ] `src/node-host/exec-policy.ts` (純轉發)

### 將被取代
- [ ] `ExecApprovalManager` → `core/tanther/state-controller.ts`
- [ ] `system-run-approval-binding.ts` → Bulge gateway 內部實現
- [ ] `system-run-approval-context.ts` → `function/tanther` context 處理

---

## 給開發者的建議

### 新增功能時

1. **永遠不要**在以下檔案新增業務邏輯:
   - `src/gateway/system-run-approval-authority.ts`
   - `src/gateway/exec-approval-manager.ts`
   - `src/infra/exec-approvals.ts` (任何 exec-approvals 相關)

2. **永遠要**在以下位置新增 Tanther 相關功能:
   - 核心類型/邏輯 → `src/core/tanther/`
   - 協調/轉接邏輯 → `src/function/tanther/`
   - 擴展管理 → `src/expansion/tanther/`
   - 自動化 → `src/gnu-auto/tanther/`
   - 互動 → `src/gnu-interact/tanther/`

### 修改現有功能時

1. 如果修改涉及 legacy 檔案，請考慮是否應該遷移到 Tanther 層
2. 保持向後相容性，使用型別別名（type aliases）
3. 更新相關測試到新邊界

---

## 統計數據

### 當前狀態 (2024-04-01)

| 指標 | 數值 |
|---|---|
| Tanther Core 程式碼 | ~6,770 行 |
| Tanther Function 程式碼 | ~350 行 |
| Tanther 總計 | ~7,840 行 |
| Legacy Adapter 檔案 | 9 個 |
| 待評估 Infra 檔案 | 26 個 |
| 架構違規 | 0 ✅ |

### 遷移完成度

- **Tanther 核心架構**: ✅ 100%
- **基礎類型遷移**: ✅ 100%
- **Gateway Legacy 標記**: ✅ 100%
- **Infra Legacy 標記**: ⚠️ 15% (主要檔案已標記)
- **整體 Bulge 遷移**: 🔄 進行中 (約 40%)

---

## 聯絡與支援

如有遷移相關問題，請參考:
- `TANTHER_MIGRATION_COMPLETE.md` - 完整遷移報告
- `scripts/architecture-check.ts` - 架構驗證
- `scripts/migration-status-check.ts` - 狀態檢查

---

*文件版本: 1.0*
*最後更新: 2024-04-01*
