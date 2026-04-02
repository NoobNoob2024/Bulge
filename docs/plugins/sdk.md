# Bulge 插件 SDK 指南

本文檔指導開發者如何為 Bulge 創建插件。

## 插件結構

```
my-plugin/
├── package.json
├── plugin.json          # 插件元數據
├── src/
│   ├── index.ts         # 入口點
│   ├── hooks.ts         # 生命週期鉤子
│   └── tools.ts         # 自定義工具
└── README.md
```

## 快速開始

### 1. 初始化插件

```bash
# 使用 Bulge CLI 創建插件模板
bulge plugin create my-plugin

cd my-plugin
npm install
```

### 2. 定義插件元數據

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "我的 Bulge 插件",
  "author": "Your Name",
  "main": "dist/index.js",
  "bulge": {
    "minVersion": "1.0.0",
    "permissions": [
      "file:read",
      "file:write",
      "exec:allow"
    ]
  }
}
```

### 3. 實現插件

```typescript
// src/index.ts
import { definePlugin } from "@bulge/plugin-sdk";

export default definePlugin({
  // 插件名稱
  name: "my-plugin",
  
  // 版本號
  version: "1.0.0",
  
  // 初始化函數
  async onLoad(context) {
    console.log("插件已加載");
    
    // 訪問配置
    const config = context.config;
    
    // 訪問日誌
    context.logger.info("插件初始化完成");
  },
  
  // 卸載函數
  async onUnload(context) {
    console.log("插件已卸載");
  },
  
  // 生命週期鉤子
  hooks: {
    // 命令執行前
    "before:execute": async (context) => {
      context.logger.debug("即將執行:", context.command);
    },
    
    // 命令執行後
    "after:execute": async (context, result) => {
      context.logger.debug("執行完成:", result);
    },
    
    // 審批請求時
    "approval:requested": async (request) => {
      // 發送通知
      await sendNotification(request);
    },
  },
  
  // 自定義工具
  tools: [
    {
      name: "my_custom_tool",
      description: "執行自定義操作",
      
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["read", "write", "delete"],
            description: "操作類型",
          },
          path: {
            type: "string",
            description: "目標路徑",
          },
          content: {
            type: "string",
            description: "寫入內容（僅寫入時需要）",
          },
        },
        required: ["action", "path"],
      },
      
      async execute(params, context) {
        const { action, path, content } = params;
        
        switch (action) {
          case "read":
            return await context.fs.readFile(path);
          case "write":
            await context.fs.writeFile(path, content);
            return { success: true };
          case "delete":
            await context.fs.delete(path);
            return { success: true };
        }
      },
    },
  ],
  
  // 自定義通道
  channels: [
    {
      name: "custom-channel",
      
      async initialize(config) {
        // 初始化通道連接
        return new CustomChannelClient(config);
      },
      
      async sendMessage(client, message) {
        await client.send(message);
      },
    },
  ],
});
```

## 工具開發

### 基本工具

```typescript
import { defineTool } from "@bulge/plugin-sdk";

export const httpRequestTool = defineTool({
  name: "http_request",
  description: "發送 HTTP 請求",
  
  parameters: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "請求 URL",
      },
      method: {
        type: "string",
        enum: ["GET", "POST", "PUT", "DELETE"],
        default: "GET",
      },
      headers: {
        type: "object",
        description: "請求頭",
      },
      body: {
        type: "string",
        description: "請求體",
      },
    },
    required: ["url"],
  },
  
  async execute(params, context) {
    const response = await fetch(params.url, {
      method: params.method,
      headers: params.headers,
      body: params.body,
    });
    
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    };
  },
});
```

### 帶審批的工具

```typescript
export const dangerousTool = defineTool({
  name: "dangerous_operation",
  description: "執行危險操作（需要審批）",
  
  // 標記需要審批
  requiresApproval: true,
  
  // 審批配置
  approvalConfig: {
    // 審批理由模板
    reasonTemplate: "請求執行危險操作: {{operation}}",
    
    // 允許的審批者
    allowedApprovers: ["admin", "supervisor"],
    
    // 超時時間（毫秒）
    timeoutMs: 300000,  // 5 分鐘
  },
  
  parameters: {
    type: "object",
    properties: {
      operation: {
        type: "string",
        description: "操作類型",
      },
    },
    required: ["operation"],
  },
  
  async execute(params, context) {
    // 這裡的代碼只在審批通過後執行
    return await executeDangerousOperation(params.operation);
  },
});
```

## 鉤子系統

### 可用鉤子

| 鉤子名稱 | 觸發時機 | 參數 |
|---------|---------|------|
| `before:execute` | 命令執行前 | `context: ExecutionContext` |
| `after:execute` | 命令執行後 | `context: ExecutionContext, result: ExecutionResult` |
| `on:error` | 執行出錯時 | `error: Error, context: ExecutionContext` |
| `approval:requested` | 審批請求創建時 | `request: ApprovalRequest` |
| `approval:resolved` | 審批決策作出時 | `request: ApprovalRequest, decision: Decision` |
| `session:start` | 會話開始時 | `session: Session` |
| `session:end` | 會話結束時 | `session: Session` |
| `tool:call` | 工具被調用時 | `tool: string, params: object` |
| `tool:result` | 工具返回結果時 | `tool: string, result: object` |

### 鉤子示例

```typescript
// 審批攔截器
const approvalInterceptor = {
  "approval:requested": async (request) => {
    // 檢查是否為高危命令
    if (isHighRiskCommand(request.command)) {
      // 發送緊急通知
      await notifySecurityTeam(request);
    }
  },
};

// 執行日誌
const executionLogger = {
  "after:execute": async (context, result) => {
    await logToDatabase({
      command: context.command,
      timestamp: new Date(),
      success: result.success,
      duration: result.duration,
    });
  },
};
```

## 配置管理

```typescript
// 定義配置模式
import { defineConfig } from "@bulge/plugin-sdk";

export const configSchema = defineConfig({
  apiKey: {
    type: "string",
    required: true,
    secret: true,  // 標記為敏感配置
  },
  endpoint: {
    type: "string",
    default: "https://api.example.com",
  },
  timeout: {
    type: "number",
    default: 30000,
    min: 1000,
    max: 60000,
  },
});

// 在插件中使用配置
export default definePlugin({
  configSchema,
  
  async onLoad(context) {
    const { apiKey, endpoint, timeout } = context.config;
    
    this.client = new ApiClient({
      apiKey,
      endpoint,
      timeout,
    });
  },
});
```

## 權限聲明

```json
{
  "bulge": {
    "permissions": [
      "file:read",
      "file:write",
      "network:request",
      "exec:allow",
      "env:read"
    ],
    "scopes": [
      "tools:read",
      "tools:write",
      "channels:read"
    ]
  }
}
```

## 發布插件

```bash
# 構建插件
npm run build

# 打包插件
bulge plugin pack

# 發布到註冊表
bulge plugin publish

# 本地安裝測試
bulge plugin install ./my-plugin-1.0.0.tgz
```

## 調試技巧

```typescript
// 使用日誌
context.logger.debug("調試信息");
context.logger.info("一般信息");
context.logger.warn("警告");
context.logger.error("錯誤");

// 使用調試器
if (context.debug) {
  debugger;
}

// 拋出可恢復錯誤
throw new PluginError("Something went wrong", {
  recoverable: true,
  retryable: true,
});
```
