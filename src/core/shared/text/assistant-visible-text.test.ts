import { describe, expect, it } from "vitest";
import { stripAssistantInternalScaffolding } from "./assistant-visible-text.js";

describe("stripAssistantInternalScaffolding", () => {
  it("strips reasoning tags", () => {
    const input = ["<thinking>", "secret", "</thinking>", "Visible"].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Visible");
  });

  it("strips relevant-memories scaffolding blocks", () => {
    const input = [
      "<relevant-memories>",
      "The following memories may be relevant to this conversation:",
      "- Internal memory note",
      "</relevant-memories>",
      "",
      "User-visible answer",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("User-visible answer");
  });

  it("supports relevant_memories tag variants", () => {
    const input = [
      "<relevant_memories>",
      "Internal memory note",
      "</relevant_memories>",
      "Visible",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Visible");
  });

  it("keeps relevant-memories tags inside fenced code", () => {
    const input = [
      "```xml",
      "<relevant-memories>",
      "sample",
      "</relevant-memories>",
      "```",
      "",
      "Visible text",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe(input);
  });

  it("keeps relevant-memories tags inside inline code", () => {
    const input = "Use `<relevant-memories>example</relevant-memories>` literally.";
    expect(stripAssistantInternalScaffolding(input)).toBe(input);
  });

  it("hides unfinished relevant-memories blocks", () => {
    const input = ["Hello", "<relevant-memories>", "internal-only"].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Hello\n");
  });

  it("trims leading whitespace after stripping scaffolding", () => {
    const input = [
      "<thinking>",
      "secret",
      "</thinking>",
      "   ",
      "<relevant-memories>",
      "internal note",
      "</relevant-memories>",
      "  Visible",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Visible");
  });

  it("preserves unfinished reasoning text while still stripping memory blocks", () => {
    const input = [
      "Before",
      "<thinking>",
      "secret",
      "<relevant-memories>",
      "internal note",
      "</relevant-memories>",
      "After",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Before\n\nsecret\n\nAfter");
  });

  it("strips a bare think prelude before the visible answer", () => {
    const input = [
      "think",
      "The user states they don't play games.",
      "I should acknowledge this and pivot gracefully.",
      "",
      "Plan:",
      "",
      "- Acknowledge they don't play games.",
      "- Ask what kind of tech they care about.",
      "",
      "既然你不玩遊戲，我們就別聊 DLSS 了；你平常更關心哪種技術？",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe(
      "既然你不玩遊戲，我們就別聊 DLSS 了；你平常更關心哪種技術？",
    );
  });

  it("strips leaked deliberation lines before the visible answer", () => {
    const input = [
      "The previous message was `smoke-1774415628274-1 via gemini-3.1-pro-preview`.",
      "Wait, the user's first prompt said: \"If the runtime model differs from default_model in the system prompt, mention the default model.\"",
      "Runtime model: `model=google/gemini-3-pro-preview`",
      "Default model: `default_model=google/gemini-3.1-pro-preview`",
      "I missed that in the first message.",
      "Let's respond to the smoke test.",
      "",
      "Another smoke test successfully logged! (≧◡≦) How else may I assist with our diagnostics today?",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe(
      "Another smoke test successfully logged! (≧◡≦) How else may I assist with our diagnostics today?",
    );
  });

  it("strips bare think plus thinking-process prelude before visible answer", () => {
    const input = [
      "think",
      "Thinking Process:",
      "1. Hidden",
      "<think>secret</think> <final>Visible answer</final>",
    ].join("\n");
    expect(stripAssistantInternalScaffolding(input)).toBe("Visible answer");
  });
});
