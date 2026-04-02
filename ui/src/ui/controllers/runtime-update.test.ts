import { describe, expect, it, vi } from "vitest";
import { runRuntimeUpdate, type RuntimeUpdateState } from "../gnu-interact/surfaces/usage/controllers/runtime-update.ts";

function createState(): RuntimeUpdateState {
  return {
    client: null,
    connected: false,
    updateRunning: false,
    sessionKey: "main",
    lastError: null,
  };
}

describe("runRuntimeUpdate", () => {
  it("runs update with the active session key", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true });
    const state = createState();
    state.connected = true;
    state.sessionKey = "agent:main:web:dm:test";
    state.client = { request } as unknown as RuntimeUpdateState["client"];

    await runRuntimeUpdate(state);

    expect(request).toHaveBeenCalledWith("update.run", {
      sessionKey: "agent:main:web:dm:test",
    });
    expect(state.updateRunning).toBe(false);
    expect(state.lastError).toBeNull();
  });

  it("surfaces structured update failures", async () => {
    const request = vi.fn().mockResolvedValue({
      ok: false,
      result: { status: "blocked", reason: "restart required" },
    });
    const state = createState();
    state.connected = true;
    state.client = { request } as unknown as RuntimeUpdateState["client"];

    await runRuntimeUpdate(state);

    expect(state.lastError).toBe("Update blocked: restart required");
    expect(state.updateRunning).toBe(false);
  });
});
