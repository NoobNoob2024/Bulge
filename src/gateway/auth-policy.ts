import type {
  GatewayAuthConfig,
  GatewayTailscaleMode,
  GatewayTrustedProxyConfig,
} from "../config/config.js";
import { hasConfiguredSecretInput, resolveSecretInputRef } from "../config/types.secrets.js";
import { resolveGatewayCredentialsFromValues } from "./credentials.js";

export type GatewayAuthStrategy = "none" | "shared-secret" | "trusted-proxy";
export type GatewaySharedSecretKind = "token" | "password";
export type ResolvedGatewayAuthMode = "none" | "token" | "password" | "trusted-proxy";
export type ResolvedGatewayAuthModeSource =
  | "override"
  | "config"
  | "password"
  | "token"
  | "default";
export type GatewayHeaderAuthStrategy = "disabled" | "verified-tailscale-ws";
export type GatewayLocalBypassStrategy = "disabled" | "loopback-host-only";

export type ResolvedGatewayAuthPolicy = {
  strategy?: GatewayAuthStrategy;
  sharedSecretKind?: GatewaySharedSecretKind;
  mode: ResolvedGatewayAuthMode;
  modeSource?: ResolvedGatewayAuthModeSource;
  token?: string;
  password?: string;
  allowTailscale: boolean;
  headerAuthStrategy?: GatewayHeaderAuthStrategy;
  localBypassStrategy?: GatewayLocalBypassStrategy;
  trustedProxy?: GatewayTrustedProxyConfig;
};

export type GatewayStartupAuthPlan = {
  selectedMode: ResolvedGatewayAuthMode;
  selectedModeSource: ResolvedGatewayAuthModeSource;
  resolveTokenSecretRef: boolean;
  resolvePasswordSecretRef: boolean;
};

function mergeGatewayAuthConfig(
  baseAuthConfig?: GatewayAuthConfig | null,
  authOverride?: GatewayAuthConfig | null,
): GatewayAuthConfig {
  const authConfig: GatewayAuthConfig = { ...baseAuthConfig };
  if (!authOverride) {
    return authConfig;
  }
  if (authOverride.mode !== undefined) {
    authConfig.mode = authOverride.mode;
  }
  if (authOverride.token !== undefined) {
    authConfig.token = authOverride.token;
  }
  if (authOverride.password !== undefined) {
    authConfig.password = authOverride.password;
  }
  if (authOverride.allowTailscale !== undefined) {
    authConfig.allowTailscale = authOverride.allowTailscale;
  }
  if (authOverride.rateLimit !== undefined) {
    authConfig.rateLimit = authOverride.rateLimit;
  }
  if (authOverride.trustedProxy !== undefined) {
    authConfig.trustedProxy = authOverride.trustedProxy;
  }
  return authConfig;
}

function resolveMergedGatewayAuthInputs(params: {
  authConfig?: GatewayAuthConfig | null;
  authOverride?: GatewayAuthConfig | null;
  env?: NodeJS.ProcessEnv;
}) {
  const authConfig = mergeGatewayAuthConfig(params.authConfig, params.authOverride);
  const env = params.env ?? process.env;
  const tokenRef = resolveSecretInputRef({ value: authConfig.token }).ref;
  const passwordRef = resolveSecretInputRef({ value: authConfig.password }).ref;
  const resolvedCredentials = resolveGatewayCredentialsFromValues({
    configToken: tokenRef ? undefined : authConfig.token,
    configPassword: passwordRef ? undefined : authConfig.password,
    env,
    includeLegacyEnv: false,
    tokenPrecedence: "config-first",
    passwordPrecedence: "config-first",
  });
  return {
    authConfig,
    authOverride: params.authOverride ?? undefined,
    tokenRef,
    passwordRef,
    token: resolvedCredentials.token,
    password: resolvedCredentials.password,
  };
}

export function resolveGatewayAuthPolicy(params: {
  authConfig?: GatewayAuthConfig | null;
  authOverride?: GatewayAuthConfig | null;
  env?: NodeJS.ProcessEnv;
  tailscaleMode?: GatewayTailscaleMode;
}): ResolvedGatewayAuthPolicy {
  const { authConfig, authOverride, token, password } = resolveMergedGatewayAuthInputs(params);
  const trustedProxy = authConfig.trustedProxy;

  let mode: ResolvedGatewayAuthMode;
  let modeSource: ResolvedGatewayAuthModeSource;
  if (authOverride?.mode !== undefined) {
    mode = authOverride.mode;
    modeSource = "override";
  } else if (authConfig.mode) {
    mode = authConfig.mode;
    modeSource = "config";
  } else if (password) {
    mode = "password";
    modeSource = "password";
  } else if (token) {
    mode = "token";
    modeSource = "token";
  } else {
    mode = "token";
    modeSource = "default";
  }

  const strategy: GatewayAuthStrategy =
    mode === "trusted-proxy" ? "trusted-proxy" : mode === "none" ? "none" : "shared-secret";
  const sharedSecretKind: GatewaySharedSecretKind | undefined =
    mode === "token" ? "token" : mode === "password" ? "password" : undefined;
  const allowTailscale =
    authConfig.allowTailscale ??
    (params.tailscaleMode === "serve" &&
      strategy === "shared-secret" &&
      sharedSecretKind === "token");

  return {
    strategy,
    sharedSecretKind,
    mode,
    modeSource,
    token,
    password,
    allowTailscale,
    headerAuthStrategy: allowTailscale ? "verified-tailscale-ws" : "disabled",
    localBypassStrategy: "loopback-host-only",
    trustedProxy,
  };
}

export function resolveGatewayStartupAuthPlan(params: {
  authConfig?: GatewayAuthConfig | null;
  authOverride?: GatewayAuthConfig | null;
  env?: NodeJS.ProcessEnv;
  defaults?: NonNullable<import("../config/config.js").OpenClawConfig["secrets"]>["defaults"];
}): GatewayStartupAuthPlan {
  const env = params.env ?? process.env;
  const { authConfig, authOverride } = resolveMergedGatewayAuthInputs(params);
  const defaults = params.defaults;
  const overrideTokenConfigured =
    typeof authOverride?.token === "string" && authOverride.token.trim().length > 0;
  const overridePasswordConfigured =
    typeof authOverride?.password === "string" && authOverride.password.trim().length > 0;
  const envTokenConfigured =
    typeof env.BULGE_GATEWAY_TOKEN === "string" && env.BULGE_GATEWAY_TOKEN.trim().length > 0;
  const envPasswordConfigured =
    typeof env.BULGE_GATEWAY_PASSWORD === "string" &&
    env.BULGE_GATEWAY_PASSWORD.trim().length > 0;
  const configTokenConfigured = hasConfiguredSecretInput(authConfig.token, defaults);
  const configPasswordConfigured = hasConfiguredSecretInput(authConfig.password, defaults);

  let selectedMode: ResolvedGatewayAuthMode;
  let selectedModeSource: ResolvedGatewayAuthModeSource;
  if (authOverride?.mode !== undefined) {
    selectedMode = authOverride.mode;
    selectedModeSource = "override";
  } else if (authConfig.mode) {
    selectedMode = authConfig.mode;
    selectedModeSource = "config";
  } else if (overridePasswordConfigured || envPasswordConfigured || configPasswordConfigured) {
    selectedMode = "password";
    selectedModeSource = "password";
  } else if (overrideTokenConfigured || envTokenConfigured || configTokenConfigured) {
    selectedMode = "token";
    selectedModeSource = "token";
  } else {
    selectedMode = "token";
    selectedModeSource = "default";
  }

  const resolveTokenSecretRef =
    selectedMode === "token" &&
    !overrideTokenConfigured &&
    !envTokenConfigured &&
    configTokenConfigured;
  const resolvePasswordSecretRef =
    selectedMode === "password" &&
    !overridePasswordConfigured &&
    !envPasswordConfigured &&
    configPasswordConfigured;

  return {
    selectedMode,
    selectedModeSource,
    resolveTokenSecretRef,
    resolvePasswordSecretRef,
  };
}
