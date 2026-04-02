# Bulge 工具集成指南

本文檔描述如何為 Bulge 集成新的工具（Tool）。

## 工具概述

Bulge 中的工具是 AI 代理可以調用的功能單元。工具可以是：

- **內置工具**: Bulge 核心提供的工具（如文件操作、命令執行）
- **插件工具**: 通過插件擴展的工具
- **技能工具**: 動態加載的技能（Skill）工具

## 工具接口

```typescript
interface Tool {
  // 工具名稱（唯一標識符）
  name: string;
  
  // 工具描述（用於 AI 理解用途）
  description: string;
  
  // 參數模式（JSON Schema）
  parameters: JSONSchema;
  
  // 執行函數
  execute: (params: object, context: ToolContext) => Promise<ToolResult>;
  
  // 可選: 審批配置
  requiresApproval?: boolean;
  approvalConfig?: ApprovalConfig;
}
```

## 創建工具

### 基礎工具示例

```typescript
// tools/file-reader.ts
import { defineTool } from "@bulge/core";

export const fileReaderTool = defineTool({
  name: "read_file",
  description: "讀取文件內容",
  
  parameters: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "文件路徑（相對於工作目錄）",
      },
      encoding: {
        type: "string",
        enum: ["utf8", "base64", "binary"],
        default: "utf8",
        description: "文件編碼",
      },
      limit: {
        type: "number",
        default: 10000,
        description: "最大讀取字節數",
      },
    },
    required: ["path"],
  },
  
  async execute(params, context) {
    const { path, encoding, limit } = params;
    
    // 驗證路徑安全
    const resolvedPath = context.resolvePath(path);
    if (!context.isPathAllowed(resolvedPath)) {
      throw new Error(`路徑不在允許範圍內: ${path}`);
    }
    
    // 讀取文件
    const content = await context.fs.readFile(resolvedPath, {
      encoding,
      limit,
    });
    
    return {
      content,
      path: resolvedPath,
      size: content.length,
    };
  },
});
```

### 帶審批的工具

```typescript
// tools/system-executor.ts
export const systemExecutorTool = defineTool({
  name: "execute_command",
  description: "執行系統命令",
  
  // 啟用審批
  requiresApproval: true,
  
  approvalConfig: {
    // 審批理由模板
    reasonTemplate: "執行命令: {{command}}",
    
    // 允許自動允許的安全命令
    autoAllowPatterns: [
      /^git\s+(status|log|diff|show)/,
      /^ls\s+/,
      /^cat\s+/,
    ],
    
    // 審批超時
    timeoutMs: 120000,
    
    // 緊急聯繫方式
    urgencyContact: {
      type: "dm",
      target: "admin",
    },
  },
  
  parameters: {
    type: "object",
    properties: {
      command: {
        type: "string",
        description: "要執行的命令",
      },
      cwd: {
        type: "string",
        description: "工作目錄",
      },
      timeout: {
        type: "number",
        default: 60000,
        description: "超時時間（毫秒）",
      },
    },
    required: ["command"],
  },
  
  async execute(params, context) {
    const { command, cwd, timeout } = params;
    
    // 這裡的代碼只在審批通過後執行
    const result = await context.exec(command, {
      cwd: cwd || context.workspaceRoot,
      timeout,
      captureOutput: true,
    });
    
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      duration: result.duration,
    };
  },
});
```

### 流式輸出工具

```typescript
// tools/streaming-generator.ts
export const streamingGeneratorTool = defineTool({
  name: "generate_content",
  description: "生成內容（流式輸出）",
  
  parameters: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        description: "生成提示",
      },
      model: {
        type: "string",
        default: "gpt-4",
        description: "使用的模型",
      },
    },
    required: ["prompt"],
  },
  
  // 標記為流式工具
  streaming: true,
  
  async *execute(params, context) {
    const { prompt, model } = params;
    
    const stream = await context.llm.generateStream({
      prompt,
      model,
    });
    
    for await (const chunk of stream) {
      yield {
        type: "chunk",
        content: chunk.content,
      };
    }
    
    yield {
      type: "complete",
      totalTokens: stream.totalTokens,
    };
  },
});
```

## 工具上下文

```typescript
interface ToolContext {
  // 當前會話
  session: Session;
  
  // 工作空間根目錄
  workspaceRoot: string;
  
  // 文件系統操作
  fs: FileSystem;
  
  // 綰絡請求
  fetch: typeof fetch;
  
  // 執行命令
  exec: (command: string, options?: ExecOptions) => Promise<ExecResult>;
  
  // LLM 調用
  llm: LLMClient;
  
  // 日誌
  logger: Logger;
  
  // 審批請求
  requestApproval: (request: ApprovalRequest) => Promise<Decision>;
  
  // 路徑解析
  resolvePath: (path: string) => string;
  
  // 路徑安全檢查
  isPathAllowed: (path: string) => boolean;
  
  // 發送消息
  sendMessage: (message: string) => Promise<void>;
  
  // 用戶確認
  confirm: (message: string) => Promise<boolean>;
  
  // 用戶輸入
  prompt: (message: string, options?: PromptOptions) => Promise<string>;
}
```

## 工具安全

### 路徑安全

```typescript
async execute(params, context) {
  // 始終解析和驗證路徑
  const resolvedPath = context.resolvePath(params.path);
  
  // 檢查路徑是否在允許範圍內
  if (!context.isPathAllowed(resolvedPath)) {
    throw new PathNotAllowedError(resolvedPath);
  }
  
  // 防止路徑遍歷
  if (resolvedPath.includes("..")) {
    throw new InvalidPathError("路徑不能包含父目錄引用");
  }
  
  // 執行操作
  return await context.fs.readFile(resolvedPath);
}
```

### 命令安全

```typescript
async execute(params, context) {
  const { command } = params;
  
  // 解析命令
  const parsed = parseCommand(command);
  
  // 檢查危險命令
  if (isDangerousCommand(parsed)) {
    throw new DangerousCommandError(command);
  }
  
  // 檢查是否需要審批
  if (requiresApproval(parsed)) {
    const decision = await context.requestApproval({
      type: "command",
      command,
      reason: "執行潛在危險命令",
    });
    
    if (decision !== "allow") {
      throw new ApprovalDeniedError();
    }
  }
  
  // 在沙箱中執行
  return await context.exec(parsed.executable, parsed.args, {
    sandbox: true,
    timeout: 60000,
  });
}
```

## 工具註冊

### 在插件中註冊

```typescript
// plugin.ts
import { definePlugin } from "@bulge/plugin-sdk";
import { myCustomTool } from "./tools/my-custom-tool";

export default definePlugin({
  name: "my-plugin",
  
  tools: [myCustomTool],
});
```

### 在配置中註冊

```yaml
# bulge.config.yaml
tools:
  - name: read_file
    enabled: true
    config:
      allowedPaths:
        - ./src
        - ./docs
      
  - name: execute_command
    enabled: true
    approval:
      required: true
      timeout: 120000
```

## 工具測試

```typescript
// tools/my-tool.test.ts
import { describe, it, expect } from "vitest";
import { createToolTestContext } from "@bulge/testing";
import { myTool } from "./my-tool";

describe("myTool", () => {
  it("應該成功執行", async () => {
    const context = createToolTestContext({
      workspaceRoot: "/tmp/test",
    });
    
    const result = await myTool.execute(
      { input: "test" },
      context
    );
    
    expect(result.success).toBe(true);
  });
  
  it("應該處理錯誤", async () => {
    const context = createToolTestContext();
    
    await expect(
      myTool.execute({ invalid: true }, context)
    ).rejects.toThrow(ToolError);
  });
});
```

## 最佳實踐

1. **清晰的描述**: 工具描述應清晰說明用途，幫助 AI 正確選擇工具
2. **參數驗證**: 始終驗證和清理輸入參數
3. **錯誤處理**: 提供有意義的錯誤信息
4. **安全優先**: 危險操作必須啟用審批
5. **性能考慮**: 長時間運行的操作使用流式輸出
6. **日誌記錄**: 記錄工具調用和結果以便調試
