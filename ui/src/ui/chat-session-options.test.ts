import { describe, expect, it } from "vitest";
import {
  isCronSessionKey,
  parseSessionKey,
  resolveSessionDisplayName,
} from "./chat-session-options.ts";
import type { SessionsListResult } from "./types.ts";

type SessionRow = SessionsListResult["sessions"][number];

function row(overrides: Partial<SessionRow> & { key: string }): SessionRow {
  return { kind: "direct", updatedAt: 0, ...overrides };
}

describe("parseSessionKey", () => {
  it("identifies main, subagent, cron, and direct-channel keys", () => {
    expect(parseSessionKey("main")).toEqual({ prefix: "", fallbackName: "Main Session" });
    expect(parseSessionKey("agent:main:subagent:uuid")).toEqual({
      prefix: "Subagent:",
      fallbackName: "Subagent:",
    });
    expect(parseSessionKey("agent:main:cron:job-1")).toEqual({
      prefix: "Cron:",
      fallbackName: "Cron Job:",
    });
    expect(parseSessionKey("agent:main:telegram:direct:user123")).toEqual({
      prefix: "",
      fallbackName: "Telegram · user123",
    });
  });

  it("returns raw fallback for unknown patterns", () => {
    expect(parseSessionKey("something-unknown")).toEqual({
      prefix: "",
      fallbackName: "something-unknown",
    });
  });
});

describe("resolveSessionDisplayName", () => {
  it("uses typed fallback when no row metadata exists", () => {
    expect(resolveSessionDisplayName("agent:main:cron:job-1")).toBe("Cron Job:");
  });

  it("prefers trimmed labels and avoids double prefixes", () => {
    expect(resolveSessionDisplayName("k", row({ key: "k", label: "  General  " }))).toBe("General");
    expect(
      resolveSessionDisplayName(
        "agent:main:subagent:abc",
        row({ key: "agent:main:subagent:abc", label: "Subagent: Runner" }),
      ),
    ).toBe("Subagent: Runner");
  });
});

describe("isCronSessionKey", () => {
  it("recognizes cron keys and rejects non-cron keys", () => {
    expect(isCronSessionKey("cron:daily")).toBe(true);
    expect(isCronSessionKey("agent:main:cron:daily")).toBe(true);
    expect(isCronSessionKey("main")).toBe(false);
    expect(isCronSessionKey("agent:main:slack:cron:job")).toBe(false);
  });
});
