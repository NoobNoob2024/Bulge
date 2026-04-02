import { beforeEach, describe, expect, it, vi } from "vitest";

const { buildSharedSystemPromptMock } = vi.hoisted(() => ({
  buildSharedSystemPromptMock: vi.fn(() => "cli prompt"),
}));

vi.mock("../system-prompt-kernel.js", () => ({
  buildSharedSystemPrompt: buildSharedSystemPromptMock,
}));

vi.mock("../../tts/tts.js", () => ({
  buildTtsSystemPromptHint: vi.fn(() => "tts hint"),
}));

vi.mock("../owner-display.js", () => ({
  resolveOwnerDisplaySetting: vi.fn(() => ({
    ownerDisplay: "hash",
    ownerDisplaySecret: "secret",
  })),
}));

import { buildSystemPrompt } from "./helpers.js";

describe("cli-runner buildSystemPrompt", () => {
  beforeEach(() => {
    buildSharedSystemPromptMock.mockClear();
  });

  it("routes CLI prompt assembly through the shared kernel", () => {
    const prompt = buildSystemPrompt({
      workspaceDir: "/tmp/workspace",
      config: {},
      defaultThinkLevel: "high",
      extraSystemPrompt: "Tools are disabled.",
      ownerNumbers: ["+123"],
      heartbeatPrompt: "hb",
      docsPath: "/tmp/docs",
      tools: [],
      modelDisplay: "openai/gpt-5.1",
      agentId: "main",
    });

    expect(prompt).toBe("cli prompt");
    expect(buildSharedSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceDir: "/tmp/workspace",
        config: {},
        agentId: "main",
        runtime: expect.objectContaining({
          host: "bulge",
          model: "openai/gpt-5.1",
        }),
        docsPath: "/tmp/docs",
        heartbeatPrompt: "hb",
        ownerNumbers: ["+123"],
        ttsHint: "tts hint",
      }),
    );
  });
});
