import { describe, expect, it } from "vitest";
import { shortenText } from "./text-format.js";

describe("shortenText", () => {
  it("returns original text when it fits", () => {
    expect(shortenText("bulge", 16)).toBe("bulge");
  });

  it("truncates and appends ellipsis when over limit", () => {
    expect(shortenText("bulge-status-output", 10)).toBe("bulge-…");
  });

  it("counts multi-byte characters correctly", () => {
    expect(shortenText("hello🙂world", 7)).toBe("hello🙂…");
  });
});
