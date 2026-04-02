/**
 * Operator Approvals Client - OpenClaw Legacy Gateway Client
 * 
 * @status LEGACY-ADAPTER
 * @category OpenClaw Integration Layer
 * @deprecated OpenClaw-specific gateway client for operator approvals
 * 
 * WHAT THIS FILE DOES:
 * - Creates GatewayClient for operator approval scenarios
 * - OpenClaw-specific connection setup with auth resolution
 * 
 * WHAT THIS FILE DOES NOT DO:
 * - Does NOT define approval logic (in core/tanther)
 * - Does NOT define transport protocol (in gateway/client.ts)
 * 
 * MIGRATION STATUS:
 * - Core approval logic: ✅ Migrated to src/core/tanther/
 * - This client: ⚠️ Still used by OpenClaw CLI for operator mode
 * 
 * REPLACEMENT PLAN:
 * - v2.0.0: Will be absorbed into OpenClaw's connection management
 * 
 * @see src/core/tanther/exec-authority.ts
 * @see src/gateway/client.ts
 */

import type { OpenClawConfig } from "../config/config.js";
import { GATEWAY_CLIENT_MODES, GATEWAY_CLIENT_NAMES } from "../utils/message-channel.js";
import { buildGatewayConnectionDetails } from "./call.js";
import { GatewayClient, type GatewayClientOptions } from "./client.js";
import { resolveGatewayConnectionAuth } from "./connection-auth.js";

export async function createOperatorApprovalsGatewayClient(
  params: Pick<
    GatewayClientOptions,
    "clientDisplayName" | "onClose" | "onConnectError" | "onEvent" | "onHelloOk"
  > & {
    config: OpenClawConfig;
    gatewayUrl?: string;
  },
): Promise<GatewayClient> {
  const { url: gatewayUrl, urlSource } = buildGatewayConnectionDetails({
    config: params.config,
    url: params.gatewayUrl,
  });
  const gatewayUrlOverrideSource =
    urlSource === "cli --url"
      ? "cli"
      : urlSource === "env BULGE_GATEWAY_URL"
        ? "env"
        : undefined;
  const auth = await resolveGatewayConnectionAuth({
    config: params.config,
    env: process.env,
    urlOverride: gatewayUrlOverrideSource ? gatewayUrl : undefined,
    urlOverrideSource: gatewayUrlOverrideSource,
  });

  return new GatewayClient({
    url: gatewayUrl,
    token: auth.token,
    password: auth.password,
    clientName: GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT,
    clientDisplayName: params.clientDisplayName,
    mode: GATEWAY_CLIENT_MODES.BACKEND,
    scopes: ["operator.approvals"],
    onEvent: params.onEvent,
    onHelloOk: params.onHelloOk,
    onConnectError: params.onConnectError,
    onClose: params.onClose,
  });
}
