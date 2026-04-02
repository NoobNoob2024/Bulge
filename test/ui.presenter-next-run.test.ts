import { describe, expect, it } from "vitest";
import { formatMs, formatRelativeTimestamp } from "../ui/src/ui/format.ts";

describe("ui format helpers", () => {
  it("returns n/a for nullish values", () => {
    expect(formatMs(null)).toBe("n/a");
    expect(formatMs(undefined)).toBe("n/a");
    expect(formatRelativeTimestamp(null)).toBe("n/a");
    expect(formatRelativeTimestamp(undefined)).toBe("n/a");
  });

  it("formats absolute and relative timestamps through the current UI surface", () => {
    const ts = Date.UTC(2026, 1, 23, 15, 0, 0);
    expect(formatMs(ts)).not.toBe("n/a");
    expect(formatRelativeTimestamp(ts)).toMatch(/(ago|in |\bjust now\b|\b<1m\b)/);
  });
});
