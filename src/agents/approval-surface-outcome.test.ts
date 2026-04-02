import { describe, expect, it } from "vitest";
import { buildExecDeniedError } from "../infra/exec-denied-surface.js";
import {
  buildApprovalSurfaceError,
  isApprovalExpiredSurfaceError,
  isApprovalRequiredSurfaceError,
  resolveApprovalSurfaceStatus,
} from "./approval-surface-outcome.js";

describe("isApprovalExpiredSurfaceError", () => {
  it("matches structured expired errors", () => {
    expect(
      isApprovalExpiredSurfaceError(buildExecDeniedError({ status: "approval-expired" })),
    ).toBe(true);
  });

  it("ignores plain wording without structured status", () => {
    expect(isApprovalExpiredSurfaceError("approval required")).toBe(false);
  });

  it("matches structured approval-required errors", () => {
    expect(
      isApprovalRequiredSurfaceError(buildExecDeniedError({ status: "approval-required" })),
    ).toBe(true);
    expect(isApprovalRequiredSurfaceError(buildExecDeniedError({ status: "allowlist-miss" }))).toBe(
      false,
    );
  });

  it("does not treat generic denied wording as approval-expired", () => {
    expect(isApprovalExpiredSurfaceError("request denied for another reason")).toBe(false);
  });
});

describe("approval surface decision helpers", () => {
  it("normalizes approval decisions into a shared status family", () => {
    expect(resolveApprovalSurfaceStatus("allow-once")).toBe("approved");
    expect(resolveApprovalSurfaceStatus("deny")).toBe("user-denied");
    expect(resolveApprovalSurfaceStatus(undefined)).toBe("approval-expired");
    expect(resolveApprovalSurfaceStatus("allow-never")).toBe("invalid-decision");
  });

  it("builds user-facing approval errors from normalized statuses", () => {
    expect(buildApprovalSurfaceError("user-denied").message).toBe("exec denied: user denied");
    expect(buildApprovalSurfaceError("approval-expired").message).toBe(
      "exec denied: approval timed out",
    );
    expect(buildApprovalSurfaceError("invalid-decision").message).toBe(
      "exec denied: invalid approval decision",
    );
  });
});
