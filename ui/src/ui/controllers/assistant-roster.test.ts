import { describe, expect, it } from "vitest";
import { createAssistantRosterTestState } from "../test-helpers/controller-state.ts";
import { loadAssistantRoster } from "../gnu-interact/surfaces/connector/controllers/assistant-roster.ts";

describe("loadAssistantRoster", () => {
  it("preserves selected assistant when it still exists in the roster", async () => {
    const { state, request } = createAssistantRosterTestState();
    state.assistantSelectedId = "kimi";
    request.mockResolvedValue({
      defaultId: "main",
      mainKey: "main",
      scope: "per-sender",
      agents: [
        { id: "main", name: "main" },
        { id: "kimi", name: "kimi" },
      ],
    });

    await loadAssistantRoster(state);

    expect(state.assistantSelectedId).toBe("kimi");
  });

  it("resets to default when selected assistant is removed", async () => {
    const { state, request } = createAssistantRosterTestState();
    state.assistantSelectedId = "removed-agent";
    request.mockResolvedValue({
      defaultId: "main",
      mainKey: "main",
      scope: "per-sender",
      agents: [
        { id: "main", name: "main" },
        { id: "kimi", name: "kimi" },
      ],
    });

    await loadAssistantRoster(state);

    expect(state.assistantSelectedId).toBe("main");
  });

  it("sets default when no assistant is selected", async () => {
    const { state, request } = createAssistantRosterTestState();
    state.assistantSelectedId = null;
    request.mockResolvedValue({
      defaultId: "main",
      mainKey: "main",
      scope: "per-sender",
      agents: [
        { id: "main", name: "main" },
        { id: "kimi", name: "kimi" },
      ],
    });

    await loadAssistantRoster(state);

    expect(state.assistantSelectedId).toBe("main");
  });
});
