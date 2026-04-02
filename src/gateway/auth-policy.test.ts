import { describe, expect, it } from "vitest";
import {
  assertExplicitGatewayAuthModeWhenBothConfigured,
  EXPLICIT_GATEWAY_AUTH_MODE_REQUIRED_ERROR,
} from "./auth-mode-policy.js";
import { resolveGatewayAuthPolicy, resolveGatewayStartupAuthPlan } from "./auth-policy.js";

describe("resolveGatewayAuthPolicy", () => {
  it("reduces token mode to shared-secret strategy with token kind", () => {
    expect(
      resolveGatewayAuthPolicy({
        authConfig: { token: "tok" },
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      strategy: "shared-secret",
      sharedSecretKind: "token",
      mode: "token",
    });
  });

  it("reduces password mode to shared-secret strategy with password kind", () => {
    expect(
      resolveGatewayAuthPolicy({
        authConfig: { password: "pw" },
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      strategy: "shared-secret",
      sharedSecretKind: "password",
      mode: "password",
    });
  });

  it("keeps trusted-proxy as its own strategy", () => {
    expect(
      resolveGatewayAuthPolicy({
        authConfig: {
          mode: "trusted-proxy",
          trustedProxy: { userHeader: "x-forwarded-user" },
        },
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      strategy: "trusted-proxy",
      mode: "trusted-proxy",
      sharedSecretKind: undefined,
    });
  });

  it("makes tailscale/header auth an explicit ws-only policy instead of a parallel mode", () => {
    expect(
      resolveGatewayAuthPolicy({
        authConfig: { token: "tok", allowTailscale: true },
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      strategy: "shared-secret",
      sharedSecretKind: "token",
      headerAuthStrategy: "verified-tailscale-ws",
      localBypassStrategy: "loopback-host-only",
    });
  });
});

describe("resolveGatewayStartupAuthPlan", () => {
  it("selects password before token when mode is implicit", () => {
    expect(
      resolveGatewayStartupAuthPlan({
        authConfig: {
          token: { source: "env", provider: "default", id: "GW_TOKEN" },
          password: { source: "env", provider: "default", id: "GW_PASSWORD" },
        },
        env: {
          BULGE_GATEWAY_PASSWORD: "pw",
        } as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      selectedMode: "password",
      selectedModeSource: "password",
      resolveTokenSecretRef: false,
      resolvePasswordSecretRef: false,
    });
  });

  it("resolves only the selected token secret ref when token mode wins", () => {
    expect(
      resolveGatewayStartupAuthPlan({
        authConfig: {
          token: { source: "env", provider: "default", id: "GW_TOKEN" },
        },
        env: {} as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      selectedMode: "token",
      selectedModeSource: "token",
      resolveTokenSecretRef: true,
      resolvePasswordSecretRef: false,
    });
  });

  it("keeps trusted-proxy authoritative even when token/password are also configured", () => {
    expect(
      resolveGatewayStartupAuthPlan({
        authConfig: {
          mode: "trusted-proxy",
          trustedProxy: { userHeader: "x-forwarded-user" },
          token: { source: "env", provider: "default", id: "GW_TOKEN" },
          password: { source: "env", provider: "default", id: "GW_PASSWORD" },
        },
        env: {
          BULGE_GATEWAY_TOKEN: "env-token",
          BULGE_GATEWAY_PASSWORD: "env-password",
        } as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      selectedMode: "trusted-proxy",
      selectedModeSource: "config",
      resolveTokenSecretRef: false,
      resolvePasswordSecretRef: false,
    });
  });

  it("keeps none mode authoritative even when token/password are also configured", () => {
    expect(
      resolveGatewayStartupAuthPlan({
        authConfig: {
          mode: "none",
          token: { source: "env", provider: "default", id: "GW_TOKEN" },
          password: { source: "env", provider: "default", id: "GW_PASSWORD" },
        },
        env: {
          BULGE_GATEWAY_TOKEN: "env-token",
          BULGE_GATEWAY_PASSWORD: "env-password",
        } as NodeJS.ProcessEnv,
      }),
    ).toMatchObject({
      selectedMode: "none",
      selectedModeSource: "config",
      resolveTokenSecretRef: false,
      resolvePasswordSecretRef: false,
    });
  });
});

describe("gateway auth weak-config policy", () => {
  it("rejects ambiguous dual auth config unless mode is explicit", () => {
    expect(() =>
      assertExplicitGatewayAuthModeWhenBothConfigured({
        gateway: {
          auth: {
            token: "token-value",
            password: "password-value",
          },
        },
      }),
    ).toThrow(EXPLICIT_GATEWAY_AUTH_MODE_REQUIRED_ERROR);
  });
});
