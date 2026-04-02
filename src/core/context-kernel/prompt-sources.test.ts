import { describe, expect, it } from "vitest";
import { buildPromptAssemblySources } from "./prompt-sources.js";

describe("buildPromptAssemblySources", () => {
  it("produces equivalent receipts for equivalent CLI and embedded inputs", () => {
    const shared = {
      promptChars: 12,
      systemPromptChars: 40,
      systemPromptReport: {
        injectedWorkspaceFiles: [
          {
            name: "AGENTS.md",
            path: "AGENTS.md",
            missing: false,
            rawChars: 100,
            injectedChars: 40,
            truncated: false,
          },
        ],
        skills: {
          promptChars: 24,
          entries: [{ name: "demo", blockChars: 24 }],
        },
        tools: {
          listChars: 10,
          schemaChars: 0,
          entries: [{ name: "read", summaryChars: 4, schemaChars: 0, propertiesCount: 1 }],
        },
      },
      extraSystemPrompt: "extra",
      imagesCount: 0,
      bootstrapFilesCount: 1,
      contextFilesCount: 1,
      toolsCount: 1,
      clientToolsCount: 0,
      reasonPrefix: "entrypoint",
    };

    const cliLike = buildPromptAssemblySources(shared);
    const embeddedLike = buildPromptAssemblySources({
      ...shared,
      toolCatalog: [{ name: "read" } as never],
    });

    expect(cliLike).toEqual(embeddedLike);
  });

  it("emits dropped entries when optional prompt inputs are absent", () => {
    const sources = buildPromptAssemblySources({
      promptChars: 8,
      systemPromptChars: 20,
      reasonPrefix: "entrypoint",
    });

    expect(sources.find((source) => source.kind === "images")).toEqual(
      expect.objectContaining({
        mode: "dropped",
        reason: "no_images",
      }),
    );
    expect(sources.find((source) => source.kind === "skills_prompt")).toEqual(
      expect.objectContaining({
        mode: "dropped",
        reason: "no_skills_prompt",
      }),
    );
    expect(sources.find((source) => source.kind === "client_tools")).toEqual(
      expect.objectContaining({
        mode: "dropped",
        reason: "no_client_tools",
      }),
    );
  });
});
