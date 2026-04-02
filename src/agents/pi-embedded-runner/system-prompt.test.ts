import { beforeEach, describe, expect, it, vi } from "vitest";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";

const { buildSharedSystemPromptMock } = vi.hoisted(() => ({
  buildSharedSystemPromptMock: vi.fn(() => "embedded prompt"),
}));

vi.mock("../system-prompt-kernel.js", () => ({
  buildSharedSystemPrompt: buildSharedSystemPromptMock,
}));

import { buildEmbeddedSystemPrompt } from "./system-prompt.js";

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

describe("buildEmbeddedSystemPrompt", () => {
  beforeEach(() => {
    buildSharedSystemPromptMock.mockClear();
  });

  it("routes embedded prompt assembly through the shared kernel", () => {
    const prompt = buildEmbeddedSystemPrompt({
      workspaceDir: "/tmp/workspace",
      config: {},
      agentId: "main",
      cwd: "/tmp/workspace",
      reasoningTagHint: true,
      runtime: {
        host: "bulge",
        os: "Linux",
        arch: "x64",
        node: process.version,
        model: "openai/gpt-5.1",
      },
      tools: [tool],
      modelAliasLines: ["- fast: openai/gpt-5.1"],
    });

    expect(prompt).toBe("embedded prompt");
    expect(buildSharedSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceDir: "/tmp/workspace",
        config: {},
        agentId: "main",
        cwd: "/tmp/workspace",
        runtime: expect.objectContaining({
          host: "bulge",
          model: "openai/gpt-5.1",
        }),
        modelAliasLines: ["- fast: openai/gpt-5.1"],
        reasoningTagHint: true,
      }),
    );
  });
});
