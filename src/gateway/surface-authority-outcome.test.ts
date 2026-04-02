import { describe, expect, it } from "vitest";
import {
  normalizeSurfaceAuthorityStatus,
  resolveSurfaceAuthorityStatusFromError,
} from "./surface-authority-outcome.js";

describe("normalizeSurfaceAuthorityStatus", () => {
  it("maps approval expiry to expired", () => {
    expect(
      normalizeSurfaceAuthorityStatus({
        code: "APPROVAL_EXPIRED",
      }),
    ).toBe("expired");
  });

  it("maps explicit structured status without consulting wording", () => {
    expect(
      normalizeSurfaceAuthorityStatus({
        status: "expired",
      }),
    ).toBe("expired");
  });

  it("maps consumed approvals to blocked", () => {
    expect(
      normalizeSurfaceAuthorityStatus({
        code: "APPROVAL_ALREADY_CONSUMED",
      }),
    ).toBe("blocked");
  });

  it("maps post-exec record failures to recording-failed by code", () => {
    expect(
      normalizeSurfaceAuthorityStatus({
        code: "RECORD_FAILED",
      }),
    ).toBe("recording-failed");
  });

  it("maps security deny and allowlist misses by code", () => {
    expect(normalizeSurfaceAuthorityStatus({ code: "SECURITY_DENY" })).toBe("denied");
    expect(normalizeSurfaceAuthorityStatus({ code: "ALLOWLIST_MISS" })).toBe("blocked");
    expect(normalizeSurfaceAuthorityStatus({ code: "APPROVAL_REQUIRED" })).toBe(
      "approval-required",
    );
  });

  it("prefers status details from structured errors", () => {
    expect(
      resolveSurfaceAuthorityStatusFromError({
        message: "legacy text should not win",
        details: { status: "expired" },
      }),
    ).toBe("expired");
  });

  it("prefers structured code regardless of unrelated payload fields", () => {
    expect(
      normalizeSurfaceAuthorityStatus({
        code: "APPROVAL_ALREADY_CONSUMED",
      }),
    ).toBe("blocked");
  });

  it("reads top-level structured status before message fallback", () => {
    expect(
      resolveSurfaceAuthorityStatusFromError({
        message: "approval required",
        status: "recording-failed",
      }),
    ).toBe("recording-failed");
  });

  it("treats plain wording without structured status as unavailable", () => {
    expect(resolveSurfaceAuthorityStatusFromError(new Error("approval required"))).toBe(
      "unavailable",
    );
  });
});
