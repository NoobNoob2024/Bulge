import { describe, expect, it } from "vitest";
import { buildControlUiEntryUrl } from "./control-ui-entry.js";

describe("buildControlUiEntryUrl", () => {
  it("builds a fragment token URL for human control-ui entry", () => {
    expect(
      buildControlUiEntryUrl({
        httpUrl: "http://127.0.0.1:18789/",
        token: "abc123",
        allowInlineToken: true,
      }),
    ).toBe("http://127.0.0.1:18789/#token=abc123");
  });

  it("keeps the human entry URL clean when inline token auth is disabled", () => {
    expect(
      buildControlUiEntryUrl({
        httpUrl: "http://127.0.0.1:18789/",
        token: "abc123",
        allowInlineToken: false,
      }),
    ).toBe("http://127.0.0.1:18789/");
  });
});
