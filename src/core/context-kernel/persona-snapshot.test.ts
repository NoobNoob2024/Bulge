import { describe, expect, it } from "vitest";
import { buildPersonaSnapshot, isPersonaContextFile } from "./persona-snapshot.js";

describe("persona snapshot", () => {
  it("detects persona files by basename", () => {
    expect(isPersonaContextFile("AGENTS.md")).toBe(true);
    expect(isPersonaContextFile("/tmp/SOUL.md")).toBe(true);
    expect(isPersonaContextFile("dir\\IDENTITY.md")).toBe(true);
    expect(isPersonaContextFile("README.md")).toBe(false);
  });

  it("clips persona replay to a deterministic snapshot", () => {
    const snapshot = buildPersonaSnapshot({
      path: "AGENTS.md",
      content: Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n"),
    });

    expect(snapshot).toContain("[persona snapshot from AGENTS.md]");
    expect(snapshot).toContain("line 1");
    expect(snapshot).toContain("line 12");
    expect(snapshot).not.toContain("line 20");
    expect(snapshot).toContain("additional non-empty lines omitted");
  });
});
