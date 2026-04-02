# Bulge API 參考

本文檔描述 Bulge 的核心 API 接口，供開發者集成和擴展。

## 核心層 API (Core Layer)

### Common Space - 命令定義

```typescript
import {
  createCommand,
  createCommandIntent,
  createCommandTarget,
  CommandState,
  IntentType,
} from "@bulge/core";

// 創建命令
const command = createCommand({
  id: "unique-command-id",
  intent: createCommandIntent({
    type: IntentType.EXECUTE,
    description: "執行系統命令",
  }),
  target: createCommandTarget({
    executable: "/bin/bash",
    arguments: ["-c", "echo hello"],
  }),
});
```

### Guard Engine - 安全檢查

```typescript
import {
  GuardEngine,
  createGuardEngine,
  GuardOutcome,
} from "@bulge/core";

// 創建 Guard Engine
const guard = createGuardEngine({
  policy: {
    requireApproval: true,
    approverTypes: ["human", "supervisor"],
  },
});

// 執行檢查
const result = await guard.evaluate(command);
if (result.outcome === GuardOutcome.APPROVE) {
  await execute(command);
}
```

### State Controller - 狀態管理

```typescript
import {
  StateController,
  createStateController,
  CommandState,
} from "@bulge/core";

// 註冊命令
const record = await stateController.register(command);

// 更新狀態
await stateController.transition(record.id, CommandState.RUNNING);

// 獲取狀態
const state = await stateController.getState(record.id);
```

## 功能層 API (Function Layer)

### 執行審批

```typescript
import {
  ExecApprovalManager,
  prepareExecApprovalRequest,
  resolveExecApprovalAuthority,
} from "@bulge/function";

// 準備審批請求
const request = prepareExecApprovalRequest({
  command: "npm install",
  cwd: "/project",
  env: process.env,
});

// 初始化審批
const manager = new ExecApprovalManager();
const record = manager.create(request, 120000);

// 等待決策
const decision = await manager.register(record, 120000);
```

### 策略評估

```typescript
import {
  evaluatePolicy,
  resolveExecApprovals,
} from "@bulge/function";

// 評估執行策略
const policy = await evaluatePolicy({
  command: "rm -rf /",
  security: "deny",  // 拒絕危險命令
  ask: "always",     // 總是詢問
});

if (policy.requiresApproval) {
  // 啟動審批流程
}
```

### Shell 命令分析

```typescript
import {
  analyzeShellCommand,
  analyzeArgvCommand,
  isWindowsPlatform,
} from "@bulge/function";

// 分析 shell 命令
const analysis = analyzeShellCommand({
  command: "ls -la | grep foo",
  cwd: "/home/user",
  env: process.env,
});

if (analysis.ok) {
  console.log("命令分段:", analysis.segments);
}
```

## 擴展層 API (Expansion Layer)

### 插件註冊

```typescript
import { definePlugin } from "@bulge/expansion";

export default definePlugin({
  name: "my-plugin",
  version: "1.0.0",
  
  hooks: {
    "before:execute": async (context) => {
      // 執行前鉤子
      console.log("即將執行:", context.command);
    },
    
    "after:execute": async (context, result) => {
      // 執行後鉤子
      console.log("執行結果:", result);
    },
  },
  
  tools: [
    {
      name: "custom-tool",
      description: "自定義工具",
      parameters: {
        type: "object",
        properties: {
          input: { type: "string" },
        },
      },
      execute: async (params) => {
        return { output: params.input };
      },
    },
  ],
});
```

### 通道集成

```typescript
import { defineChannel } from "@bulge/expansion";

export default defineChannel({
  name: "custom-channel",
  
  // 消息接收
  onMessage: async (message, context) => {
    const response = await context.process(message.content);
    await context.send(response);
  },
  
  // 審批通知
  onApprovalRequest: async (request, context) => {
    await context.notify({
      type: "approval",
      title: "需要審批",
      body: request.command,
    });
  },
});
```

## GNU 層 API (GNU Layer)

### 自動化任務

```typescript
import { defineTask, schedule } from "@bulge/gnu/auto";

// 定義任務
const cleanupTask = defineTask({
  name: "cleanup",
  schedule: "0 0 * * *",  // 每天午夜
  run: async () => {
    // 清理邏輯
  },
});

// 調度任務
await schedule(cleanupTask);
```

### 交互式工作流

```typescript
import { defineWorkflow, prompt } from "@bulge/gnu/interact";

// 定義工作流
const deployWorkflow = defineWorkflow({
  name: "deploy",
  steps: [
    {
      name: "confirm",
      run: async () => {
        const confirmed = await prompt.confirm("確定要部署嗎？");
        if (!confirmed) throw new Error("用戶取消");
      },
    },
    {
      name: "deploy",
      run: async () => {
        await exec("npm run deploy");
      },
    },
  ],
});
```

## 錯誤處理

```typescript
try {
  await execute(command);
} catch (error) {
  if (error instanceof TantherValidationError) {
    // 驗證錯誤
    console.error("驗證失敗:", error.violations);
  } else if (error instanceof ExecDeniedError) {
    // 執行被拒絕
    console.error("執行被拒絕:", error.status);
  } else {
    // 其他錯誤
    console.error("執行錯誤:", error);
  }
}
```

## 類型定義

完整的類型定義請參閱 TypeScript 聲明文件：

- `src/core/tanther/index.ts` - 核心類型
- `src/function/tanther/index.ts` - 功能類型
- `src/expansion/tanther/index.ts` - 擴展類型
