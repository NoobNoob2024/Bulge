import { beforeEach, describe, expect, it, vi } from "vitest";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";

const {
  buildAgentSystemPromptMock,
  buildSystemPromptParamsMock,
  buildToolSummaryMapMock,
  buildModelAliasLinesMock,
  resolveDefaultModelForAgentMock,
} = vi.hoisted(() => ({
  buildAgentSystemPromptMock: vi.fn(() => "shared prompt"),
  buildSystemPromptParamsMock: vi.fn(() => ({
    runtimeInfo: { host: "host", model: "openai/gpt-5", defaultModel: "openai/gpt-5" },
    userTimezone: "UTC",
    userTime: "12:00 PM",
    userTimeFormat: "12h",
  })),
  buildToolSummaryMapMock: vi.fn(() => ({ exec: "Run shell commands" })),
  buildModelAliasLinesMock: vi.fn(() => ["- fast: openai/gpt-5"]),
  resolveDefaultModelForAgentMock: vi.fn(() => ({ provider: "openai", model: "gpt-5" })),
}));

vi.mock("./model-selection.js", () => ({
  resolveDefaultModelForAgent: resolveDefaultModelForAgentMock,
}));

vi.mock("./system-prompt-params.js", () => ({
  buildSystemPromptParams: buildSystemPromptParamsMock,
}));

vi.mock("./system-prompt.js", () => ({
  buildAgentSystemPrompt: buildAgentSystemPromptMock,
}));

vi.mock("./tool-summaries.js", () => ({
  buildToolSummaryMap: buildToolSummaryMapMock,
}));

vi.mock("./model-alias-lines.js", () => ({
  buildModelAliasLines: buildModelAliasLinesMock,
}));

import { buildSharedSystemPrompt, resolveSharedSystemPromptRuntime } from "./system-prompt-kernel.js";

const tool: AgentTool = {
  name: "exec",
  label: "exec",
  description: "Run shell commands",
  parameters: Type.Object({}),
  execute: vi.fn(async () => ({
    content: [{ type: "text" as const, text: "ok" }],
    details: undefined,
  })),
};

describe("system-prompt-kernel", () => {
  beforeEach(() => {
    buildAgentSystemPromptMock.mockClear();
    buildSystemPromptParamsMock.mockClear();
    buildToolSummaryMapMock.mockClear();
    buildModelAliasLinesMock.mockClear();
    resolveDefaultModelForAgentMock.mockClear();
  });

  it("resolves default model centrally when runtime defaultModel is absent", () => {
    resolveSharedSystemPromptRuntime({
      config: {},
      agentId: "main",
      workspaceDir: "/tmp/workspace",
      cwd: "/tmp/workspace",
      runtime: {
        host: "bulge",
        os: "Linux",
        arch: "x64",
        node: process.version,
        model: "openai/gpt-5.1",
      },
    });

    expect(resolveDefaultModelForAgentMock).toHaveBeenCalledWith({
      cfg: {},
      agentId: "main",
    });
    expect(buildSystemPromptParamsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        runtime: expect.objectContaining({
          model: "openai/gpt-5.1",
          defaultModel: "openai/gpt-5",
        }),
      }),
    );
  });

  it("builds prompts through one shared assembler", () => {
    const prompt = buildSharedSystemPrompt({
      workspaceDir: "/tmp/workspace",
      config: {},
      agentId: "main",
      cwd: "/tmp/workspace",
      runtime: {
        host: "bulge",
        os: "Linux",
        arch: "x64",
        node: process.version,
        model: "openai/gpt-5.1",
        defaultModel: "openai/gpt-5",
      },
      tools: [tool],
      ownerNumbers: ["+123"],
      reasoningTagHint: true,
    });

    expect(prompt).toBe("shared prompt");
    expect(buildToolSummaryMapMock).toHaveBeenCalledWith([tool]);
    expect(buildModelAliasLinesMock).toHaveBeenCalledWith({});
    expect(buildAgentSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceDir: "/tmp/workspace",
        runtimeInfo: expect.objectContaining({
          model: "openai/gpt-5",
        }),
        toolNames: ["exec"],
        toolSummaries: { exec: "Run shell commands" },
        modelAliasLines: ["- fast: openai/gpt-5"],
        ownerNumbers: ["+123"],
        reasoningTagHint: true,
      }),
    );
  });
});
