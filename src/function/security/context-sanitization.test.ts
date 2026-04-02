import { describe, expect, it } from "vitest";
import {
  sanitizeAndCompressContextText,
  sanitizeMessagesForModelContext,
} from "./context-sanitization.js";

describe("context sanitization", () => {
  it("redacts high-privacy text before model/storage use", () => {
    const text = [
      "email alice@example.com",
      "phone +1 555 123 4567",
      "card 4242 4242 4242 4242",
      "token sk-abcdefghijklmnopqrstuvwxyz",
    ].join(" | ");

    const safe = sanitizeAndCompressContextText({ text });
    expect(safe).toContain("[redacted:email]");
    expect(safe).toContain("[redacted:phone]");
    expect(safe).toContain("[redacted:financial]");
    expect(safe).not.toContain("alice@example.com");
    expect(safe).not.toContain("4242 4242 4242 4242");
    expect(safe).not.toContain("sk-abcdefghijklmnopqrstuvwxyz");
  });

  it("compresses oversized context with an explicit marker", () => {
    const safe = sanitizeAndCompressContextText({
      text: `prefix ${"x".repeat(5000)} suffix`,
    });
    expect(safe).toContain("[compressed chars=");
    expect(safe.length).toBeLessThan(2000);
  });

  it("sanitizes model-visible text blocks and limits message count", () => {
    const result = sanitizeMessagesForModelContext({
      config: {
        memory: {
          context: {
            maxMessages: 2,
            maxVisibleChars: 80,
            keepHeadChars: 20,
            keepTailChars: 10,
          },
        },
      },
      messages: [
        { role: "user", content: "drop me" },
        {
          role: "user",
          content: [{ type: "text", text: `email bob@example.com ${"y".repeat(100)}` }],
        },
        { role: "assistant", content: "call me at +1 555 333 4444" },
      ] as never,
    });

    expect(result).toHaveLength(2);
    const userBlock = ((result[0] as { content: Array<{ text: string }> }).content[0] as {
      text: string;
    }).text;
    expect(userBlock).toContain("[redacted:email]");
    expect(userBlock).toContain("[compressed chars=");
    expect(String((result[1] as { content: string }).content)).toContain("[redacted:phone]");
  });
});
