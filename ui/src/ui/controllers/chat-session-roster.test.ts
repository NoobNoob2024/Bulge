import { afterEach, describe, expect, it, vi } from "vitest";
import { createChatSessionRosterTestState } from "../test-helpers/controller-state.ts";
import {
  deleteChatSessionRosterEntry,
  deleteChatSessionRosterEntryAndRefresh,
  loadChatSessionRoster,
  patchChatSessionRosterEntry,
} from "../gnu-interact/surfaces/chat/controllers/chat-session-roster.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("deleteChatSessionRosterEntryAndRefresh", () => {
  it("refreshes the chat session roster after a successful delete", async () => {
    const request = vi.fn(async (method: string) => {
      if (method === "sessions.delete") {
        return { ok: true };
      }
      if (method === "sessions.list") {
        return undefined;
      }
      throw new Error(`unexpected method: ${method}`);
    });
    const state = createChatSessionRosterTestState(request);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const deleted = await deleteChatSessionRosterEntryAndRefresh(state, "agent:main:test");

    expect(deleted).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(1, "sessions.delete", {
      key: "agent:main:test",
      deleteTranscript: true,
    });
    expect(request).toHaveBeenNthCalledWith(2, "sessions.list", {
      includeGlobal: true,
      includeUnknown: false,
    });
    expect(state.chatSessionRosterError).toBeNull();
    expect(state.chatSessionRosterLoading).toBe(false);
  });

  it("does not refresh the roster when the user cancels delete", async () => {
    const request = vi.fn(async () => undefined);
    const state = createChatSessionRosterTestState(request, {
      chatSessionRosterError: "existing error",
    });
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const deleted = await deleteChatSessionRosterEntryAndRefresh(state, "agent:main:test");

    expect(deleted).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(state.chatSessionRosterError).toBe("existing error");
    expect(state.chatSessionRosterLoading).toBe(false);
  });

  it("preserves the delete failure and skips refresh when delete fails", async () => {
    const request = vi.fn(async (method: string) => {
      if (method === "sessions.delete") {
        throw new Error("delete boom");
      }
      if (method === "sessions.list") {
        return undefined;
      }
      throw new Error(`unexpected method: ${method}`);
    });
    const state = createChatSessionRosterTestState(request);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const deleted = await deleteChatSessionRosterEntryAndRefresh(state, "agent:main:test");

    expect(deleted).toBe(false);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("sessions.delete", {
      key: "agent:main:test",
      deleteTranscript: true,
    });
    expect(state.chatSessionRosterError).toContain("delete boom");
    expect(state.chatSessionRosterLoading).toBe(false);
  });
});

describe("deleteChatSessionRosterEntry", () => {
  it("returns false when the roster is already loading", async () => {
    const request = vi.fn(async () => undefined);
    const state = createChatSessionRosterTestState(request, { chatSessionRosterLoading: true });

    const deleted = await deleteChatSessionRosterEntry(state, "agent:main:test");

    expect(deleted).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
});

describe("loadChatSessionRoster", () => {
  it("records roster load failures as fail-closed surface errors", async () => {
    const request = vi.fn(async () => {
      throw new Error("sessions unavailable");
    });
    const state = createChatSessionRosterTestState(request);

    await loadChatSessionRoster(state, { includeGlobal: true });

    expect(state.chatSessionRoster).toBeNull();
    expect(state.chatSessionRosterError).toContain("sessions unavailable");
    expect(state.chatSessionRosterLoading).toBe(false);
  });
});

describe("patchChatSessionRosterEntry", () => {
  it("does not refresh the roster when patch fails and keeps the patch error", async () => {
    const request = vi.fn(async (method: string) => {
      if (method === "sessions.patch") {
        throw new Error("patch boom");
      }
      if (method === "sessions.list") {
        return { sessions: [] };
      }
      throw new Error(`unexpected method: ${method}`);
    });
    const state = createChatSessionRosterTestState(request);

    await patchChatSessionRosterEntry(state, "main", { label: "ops" });

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("sessions.patch", {
      key: "main",
      label: "ops",
    });
    expect(state.chatSessionRosterError).toContain("patch boom");
    expect(state.chatSessionRoster).toBeNull();
  });
});
