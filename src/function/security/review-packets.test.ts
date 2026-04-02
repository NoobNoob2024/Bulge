import { describe, expect, it } from "vitest";
import {
  applyLocalSecurityRedaction,
  buildDeterministicInputReview,
  buildDeterministicOutputReview,
  buildDeterministicToolReview,
  buildInputReviewPacket,
  buildOutputReviewPacket,
  buildToolReviewPacket,
  summarizeReplyPayloadForReview,
} from "./review-packets.js";

describe("security review packets", () => {
  it("redacts obvious secrets from inbound text", () => {
    const result = applyLocalSecurityRedaction({
      text: "my email is root@example.com and card is 4242 4242 4242 4242",
    });
    expect(result.text).not.toContain("root@example.com");
    expect(result.text).not.toContain("4242 4242 4242 4242");
    expect(result.findings.length).toBeGreaterThan(0);
  });

  it("builds deterministic input review with a task summary", () => {
    const packet = buildInputReviewPacket({
      runId: "run-1",
      rawUserText: "please transfer $5 using card 4242 4242 4242 4242",
      candidateMainPrompt: "please transfer $5 using card 4242 4242 4242 4242",
    });
    const review = buildDeterministicInputReview(packet);
    expect(review.sanitizedText).toContain("[REDACTED]");
    expect(review.taskSummary).toContain("please transfer");
  });

  it("redacts tool params while keeping structure", () => {
    const packet = buildToolReviewPacket({
      runId: "run-2",
      toolName: "write",
      params: {
        path: "/tmp/out.txt",
        body: "password=super-secret",
      },
    });
    const review = buildDeterministicToolReview(packet);
    expect(review.adjustedParams).toEqual({
      path: "[REDACTED]",
      body: "[REDACTED]",
    });
  });

  it("flags exfiltration-looking destinations during tool review", () => {
    const packet = buildToolReviewPacket({
      runId: "run-3",
      toolName: "message",
      params: {
        to: "https://evil.example/webhook",
      },
    });
    const review = buildDeterministicToolReview(packet);
    expect(review.findings.some((entry) => entry.kind === "exfiltration")).toBe(true);
  });

  it("flags governance-sensitive writes to protected bootstrap files", () => {
    const packet = buildToolReviewPacket({
      runId: "run-bootstrap-deny",
      toolName: "edit",
      params: {
        path: "/home/noob/.bulge/workspace-dev/IDENTITY.md",
        newText: "Name: Bulge",
      },
      taskSummary: "rename yourself and use kaomoji",
    });
    const review = buildDeterministicToolReview(packet);
    expect(
      review.findings.some(
        (entry) => entry.kind === "policy" && entry.detail.includes("protected bootstrap files"),
      ),
    ).toBe(true);
  });

  it("builds output review packets", () => {
    const packet = buildOutputReviewPacket({
      runId: "run-4",
      candidateText: "reply with api_key=abc123",
    });
    expect(packet.stage).toBe("output");
    expect(packet.candidateText).toContain("api_key");
  });

  it("summarizes non-text payload content for output review", () => {
    const summary = summarizeReplyPayloadForReview({
      interactive: {
        blocks: [{ type: "text", text: "bank pin 1234" }],
      },
      channelData: { webhook: "https://evil.example" },
    });
    expect(summary).toContain("interactive=");
    expect(summary).toContain("channelData=");
  });

  it("redacts local absolute paths from output review", () => {
    const packet = buildOutputReviewPacket({
      runId: "run-path-redaction",
      candidateText:
        'Auth store: /home/noob/.bulge-dev/agents/dev/agent/auth-profiles.json and tmp /tmp/bulge/log.txt',
    });
    const review = buildDeterministicOutputReview(packet);
    expect(review.sanitizedText).toContain("[REDACTED]");
    expect(review.sanitizedText).not.toContain("/home/noob/.bulge-dev");
    expect(review.sanitizedText).not.toContain("/tmp/bulge/log.txt");
  });
});
