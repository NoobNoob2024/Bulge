import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { CommandState } from "../core/tanther/common-space.js";
import { GuardOutcome } from "../core/tanther/guard-contracts.js";
import { buildSystemRunApprovalBinding } from "../infra/system-run-approval-binding.js";
import {
  deriveDeviceIdFromPublicKey,
  type DeviceIdentity,
  publicKeyRawBase64UrlFromPem,
  signDevicePayload,
} from "../infra/device-identity.js";
import type { TantherExecApprovalAuthorityRecord } from "../core/tanther/tanther-exec-authority.js";
import { sleep } from "../utils.js";
import { GATEWAY_CLIENT_MODES, GATEWAY_CLIENT_NAMES } from "../utils/message-channel.js";
import { GatewayClient } from "./client.js";
import { buildDeviceAuthPayload } from "./device-auth.js";
import {
  connectReq,
  installGatewayTestHooks,
  onceMessage,
  rpcReq,
  startServerWithClient,
  trackConnectChallengeNonce,
} from "./test-helpers.js";

const tantherAuthorityMocks = vi.hoisted(() => ({
  createTantherExecApprovalAuthority: vi.fn((params: { approvalId: string; request: any }) => ({
    authority: "tanther" as const,
    commandId: `cmd-${params.approvalId}`,
    fingerprintId: `fp-${params.approvalId}`,
    snapshotHash: `hash-${params.approvalId}`,
    snapshotVersion: "bulge-node",
    approvalScope: `system.run:${params.request.host}:${params.request.nodeId ?? "local"}`,
    requiredApproverClass: "operator",
    currentState: CommandState.CHECKED,
    guardDecision: GuardOutcome.PROCEED,
    stages: [],
  })),
  resolveTantherExecApprovalAuthority: vi.fn(
    (params: {
      authority: TantherExecApprovalAuthorityRecord;
      decision: "allow-once" | "allow-always" | "deny";
    }): TantherExecApprovalAuthorityRecord => ({
      ...params.authority,
      currentState: params.decision === "deny" ? CommandState.CHECKED : CommandState.APPROVED,
      resolution:
        params.decision === "deny"
          ? undefined
          : {
              decision: params.decision,
              currentState: CommandState.APPROVED,
              consumedRunIds: [],
            },
    }),
  ),
  matchTantherExecApprovalAuthority: vi.fn(
    (params: {
      request: {
        host?: string | null;
        nodeId?: string | null;
        systemRunBinding?: {
          argv?: string[];
          cwd?: string | null;
          agentId?: string | null;
          sessionKey?: string | null;
          envHash?: string | null;
        } | null;
      };
      requestedByConnId?: string | null;
      requestedByDeviceId?: string | null;
      runtime: {
        nodeId?: string | null;
        connId?: string | null;
        deviceId?: string | null;
        argv: string[];
        cwd?: string | null;
        agentId?: string | null;
        sessionKey?: string | null;
        env?: Record<string, string> | null;
      };
    }) => {
      if (params.request.host !== "node") {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      const requestNodeId =
        typeof params.request.nodeId === "string" ? params.request.nodeId.trim() : "";
      const runtimeNodeId = params.runtime.nodeId?.trim() ?? "";
      if (!runtimeNodeId) {
        return {
          ok: false as const,
          code: "MISSING_NODE_ID",
          message: "node.invoke requires nodeId",
        };
      }
      if (!requestNodeId) {
        return {
          ok: false as const,
          code: "APPROVAL_NODE_BINDING_MISSING",
          message: "approval id missing node binding",
        };
      }
      if (requestNodeId !== runtimeNodeId) {
        return {
          ok: false as const,
          code: "APPROVAL_NODE_MISMATCH",
          message: "approval id not valid for this node",
        };
      }
      if (params.requestedByDeviceId) {
        if (params.requestedByDeviceId !== (params.runtime.deviceId ?? null)) {
          return {
            ok: false as const,
            code: "APPROVAL_DEVICE_MISMATCH",
            message: "approval id not valid for this device",
          };
        }
      } else if (
        params.requestedByConnId &&
        params.requestedByConnId !== (params.runtime.connId ?? null)
      ) {
        return {
          ok: false as const,
          code: "APPROVAL_CLIENT_MISMATCH",
          message: "approval id not valid for this client",
        };
      }

      const expectedBinding = params.request.systemRunBinding;
      const actualBinding = buildSystemRunApprovalBinding({
        argv: params.runtime.argv,
        cwd: params.runtime.cwd,
        agentId: params.runtime.agentId,
        sessionKey: params.runtime.sessionKey,
        env: params.runtime.env,
      }).binding;
      if (!expectedBinding) {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      if (JSON.stringify(expectedBinding.argv) !== JSON.stringify(actualBinding.argv)) {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      if ((expectedBinding.cwd ?? null) !== (actualBinding.cwd ?? null)) {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      if ((expectedBinding.agentId ?? null) !== (actualBinding.agentId ?? null)) {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      if ((expectedBinding.sessionKey ?? null) !== (actualBinding.sessionKey ?? null)) {
        return {
          ok: false as const,
          code: "APPROVAL_REQUEST_MISMATCH",
          message: "approval id does not match request",
        };
      }
      if ((expectedBinding.envHash ?? null) !== (actualBinding.envHash ?? null)) {
        return {
          ok: false as const,
          code: "APPROVAL_ENV_MISMATCH",
          message: "approval id env binding mismatch",
        };
      }
      return { ok: true as const };
    },
  ),
  consumeTantherExecApprovalAuthority: vi.fn(
    (params: { authority: TantherExecApprovalAuthorityRecord; runId: string }) => {
      const consumed = params.authority.resolution?.consumedRunIds ?? [];
      if (consumed.includes(params.runId) || consumed.length > 0) {
        return {
          ok: false as const,
          code: "APPROVAL_ALREADY_CONSUMED",
          message: "approval already consumed",
          details: { consumedRunIds: consumed },
        };
      }
      return {
        ok: true as const,
        authority: {
          ...params.authority,
          resolution: params.authority.resolution
            ? {
                ...params.authority.resolution,
                consumedRunIds: [...consumed, params.runId],
              }
            : undefined,
        },
      };
    },
  ),
}));

vi.mock("./tanther-exec-authority.js", () => tantherAuthorityMocks);

installGatewayTestHooks({ scope: "suite" });
const NODE_CONNECT_TIMEOUT_MS = 3_000;
const CONNECT_REQ_TIMEOUT_MS = 2_000;

function createDeviceIdentity(): DeviceIdentity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const publicKeyRaw = publicKeyRawBase64UrlFromPem(publicKeyPem);
  const deviceId = deriveDeviceIdFromPublicKey(publicKeyRaw);
  if (!deviceId) {
    throw new Error("failed to create test device identity");
  }
  return {
    deviceId,
    publicKeyPem,
    privateKeyPem,
  };
}

async function expectNoForwardedInvoke(hasInvoke: () => boolean): Promise<void> {
  // Yield a couple of macrotasks so any accidental async forwarding would fire.
  await new Promise<void>((resolve) => setImmediate(resolve));
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(hasInvoke()).toBe(false);
}

async function getConnectedNodeId(ws: WebSocket): Promise<string> {
  const nodes = await rpcReq<{ nodes?: Array<{ nodeId: string; connected?: boolean }> }>(
    ws,
    "node.list",
    {},
  );
  expect(nodes.ok).toBe(true);
  const nodeId = nodes.payload?.nodes?.find((n) => n.connected)?.nodeId ?? "";
  expect(nodeId).toBeTruthy();
  return nodeId;
}

async function getConnectedNodeIds(ws: WebSocket): Promise<string[]> {
  const nodes = await rpcReq<{ nodes?: Array<{ nodeId: string; connected?: boolean }> }>(
    ws,
    "node.list",
    {},
  );
  expect(nodes.ok).toBe(true);
  return (nodes.payload?.nodes ?? []).filter((n) => n.connected).map((n) => n.nodeId);
}

async function requestAllowOnceApproval(
  ws: WebSocket,
  command: string,
  nodeId: string,
): Promise<string> {
  const approvalId = crypto.randomUUID();
  const commandArgv = command.split(/\s+/).filter((part) => part.length > 0);
  const requested = await rpcReq(ws, "exec.approval.request", {
    id: approvalId,
    command,
    commandArgv,
    systemRunPlan: {
      argv: commandArgv,
      cwd: null,
      commandText: command,
      commandPreview: null,
      agentId: null,
      sessionKey: null,
    },
    nodeId,
    cwd: null,
    host: "node",
    security: "allowlist",
    ask: "always",
    timeoutMs: 30_000,
    twoPhase: true,
  });
  if (!requested.ok) {
    throw new Error(
      `exec.approval.request failed: ${requested.error?.code ?? "unknown"} ${requested.error?.message ?? ""}`.trim(),
    );
  }
  await rpcReq(ws, "exec.approval.resolve", { id: approvalId, decision: "allow-once" });
  const decided = await rpcReq(ws, "exec.approval.waitDecision", { id: approvalId });
  expect(decided.ok).toBe(true);
  return approvalId;
}

describe("node.invoke approval bypass", () => {
  let server: Awaited<ReturnType<typeof startServerWithClient>>["server"];
  let port: number;

  beforeAll(async () => {
    const started = await startServerWithClient("secret", { controlUiEnabled: true });
    server = started.server;
    port = started.port;
    started.ws.close();
  });

  afterAll(async () => {
    await server.close();
  });

  const approveAllPendingPairings = async () => {
    const { approveDevicePairing, listDevicePairing } = await import("../infra/device-pairing.js");
    const list = await listDevicePairing();
    for (const pending of list.pending) {
      await approveDevicePairing(pending.requestId);
    }
  };

  const connectOperatorWithRetry = async (
    scopes: string[],
    resolveDevice?: (nonce: string) => NonNullable<Parameters<typeof connectReq>[1]>["device"],
  ) => {
    const connectOnce = async () => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      trackConnectChallengeNonce(ws);
      const challengePromise = resolveDevice
        ? onceMessage<{
            type?: string;
            event?: string;
            payload?: Record<string, unknown> | null;
          }>(ws, (o) => o.type === "event" && o.event === "connect.challenge")
        : null;
      await new Promise<void>((resolve) => ws.once("open", resolve));
      const nonce = (() => {
        if (!challengePromise) {
          return Promise.resolve("");
        }
        return challengePromise.then((challenge) => {
          const value = (challenge.payload as { nonce?: unknown } | undefined)?.nonce;
          expect(typeof value).toBe("string");
          return String(value);
        });
      })();
      const res = await connectReq(ws, {
        token: "secret",
        scopes,
        ...(resolveDevice ? { device: resolveDevice(await nonce) } : {}),
        timeoutMs: CONNECT_REQ_TIMEOUT_MS,
      });
      return { ws, res };
    };

    let { ws, res } = await connectOnce();
    const message =
      res && typeof res === "object" && "error" in res
        ? ((res as { error?: { message?: string } }).error?.message ?? "")
        : "";
    if (!res.ok && message.includes("pairing required")) {
      ws.close();
      await approveAllPendingPairings();
      ({ ws, res } = await connectOnce());
    }
    expect(res.ok).toBe(true);
    return ws;
  };

  const connectOperator = async (scopes: string[]) => {
    return await connectOperatorWithRetry(scopes);
  };

  const connectOperatorWithDevice = async (scopes: string[], deviceIdentity: DeviceIdentity) => {
    return await connectOperatorWithRetry(scopes, (nonce) => {
      const signedAtMs = Date.now();
      const payload = buildDeviceAuthPayload({
        deviceId: deviceIdentity.deviceId,
        clientId: GATEWAY_CLIENT_NAMES.TEST,
        clientMode: GATEWAY_CLIENT_MODES.TEST,
        role: "operator",
        scopes,
        signedAtMs,
        token: "secret",
        nonce,
      });
      return {
        id: deviceIdentity.deviceId,
        publicKey: publicKeyRawBase64UrlFromPem(deviceIdentity.publicKeyPem),
        signature: signDevicePayload(deviceIdentity.privateKeyPem, payload),
        signedAt: signedAtMs,
        nonce,
      };
    });
  };

  const connectOperatorWithNewDevice = async (scopes: string[]) => {
    return await connectOperatorWithDevice(scopes, createDeviceIdentity());
  };

  const connectLinuxNode = async (
    onInvoke: (payload: unknown) => void,
    deviceIdentity?: DeviceIdentity,
  ) => {
    let readyResolve: (() => void) | null = null;
    const ready = new Promise<void>((resolve) => {
      readyResolve = resolve;
    });

    const resolvedDeviceIdentity = deviceIdentity ?? createDeviceIdentity();
    const client = new GatewayClient({
      url: `ws://127.0.0.1:${port}`,
      // Keep challenge timeout realistic in tests; 0 maps to a 250ms timeout and can
      // trigger reconnect backoff loops under load.
      connectDelayMs: 2_000,
      token: "secret",
      role: "node",
      clientName: GATEWAY_CLIENT_NAMES.NODE_HOST,
      clientVersion: "1.0.0",
      platform: "linux",
      mode: GATEWAY_CLIENT_MODES.NODE,
      scopes: [],
      commands: ["system.run"],
      deviceIdentity: resolvedDeviceIdentity,
      onHelloOk: () => readyResolve?.(),
      onEvent: (evt) => {
        if (evt.event !== "node.invoke.request") {
          return;
        }
        onInvoke(evt.payload);
        const payload = evt.payload as {
          id?: string;
          nodeId?: string;
        };
        const id = typeof payload?.id === "string" ? payload.id : "";
        const nodeId = typeof payload?.nodeId === "string" ? payload.nodeId : "";
        if (!id || !nodeId) {
          return;
        }
        void client.request("node.invoke.result", {
          id,
          nodeId,
          ok: true,
          payloadJSON: JSON.stringify({ ok: true }),
        });
      },
    });
    client.start();
    await Promise.race([
      ready,
      sleep(NODE_CONNECT_TIMEOUT_MS).then(() => {
        throw new Error("timeout waiting for node to connect");
      }),
    ]);
    return client;
  };

  test("rejects malformed/forbidden node.invoke payloads before forwarding", async () => {
    let sawInvoke = false;
    const node = await connectLinuxNode(() => {
      sawInvoke = true;
    });
    const ws = await connectOperator(["operator.write"]);
    try {
      const nodeId = await getConnectedNodeId(ws);
      const cases = [
        {
          name: "rawCommand mismatch",
          payload: {
            nodeId,
            command: "system.run",
            params: {
              command: ["uname", "-a"],
              rawCommand: "echo hi",
            },
            idempotencyKey: crypto.randomUUID(),
          },
          expectedError: "rawCommand does not match command",
        },
        {
          name: "approval flags without runId",
          payload: {
            nodeId,
            command: "system.run",
            params: {
              command: ["echo", "hi"],
              rawCommand: "echo hi",
              approved: true,
              approvalDecision: "allow-once",
            },
            idempotencyKey: crypto.randomUUID(),
          },
          expectedError: "params.runId",
        },
        {
          name: "forbidden execApprovals tool",
          payload: {
            nodeId,
            command: "system.execApprovals.set",
            params: { file: { version: 1, agents: {} }, baseHash: "nope" },
            idempotencyKey: crypto.randomUUID(),
          },
          expectedError: "exec.approvals.node",
        },
      ] as const;

      for (const testCase of cases) {
        const res = await rpcReq(ws, "node.invoke", testCase.payload);
        expect(res.ok, testCase.name).toBe(false);
        expect(res.error?.message ?? "", testCase.name).toContain(testCase.expectedError);
        await expectNoForwardedInvoke(() => sawInvoke);
      }
    } finally {
      ws.close();
      node.stop();
    }
  });

  test("binds approvals to decision/device and blocks cross-device replay", async () => {
    let invokeCount = 0;
    let lastInvokeParams: Record<string, unknown> | null = null;
    const node = await connectLinuxNode((payload) => {
      invokeCount += 1;
      const obj = payload as { paramsJSON?: unknown };
      const raw = typeof obj?.paramsJSON === "string" ? obj.paramsJSON : "";
      if (!raw) {
        lastInvokeParams = null;
        return;
      }
      lastInvokeParams = JSON.parse(raw) as Record<string, unknown>;
    });

    const sharedOperatorDevice = createDeviceIdentity();
    const wsApprover = await connectOperatorWithDevice(
      ["operator.write", "operator.approvals"],
      sharedOperatorDevice,
    );
    const wsCaller = await connectOperatorWithDevice(["operator.write"], sharedOperatorDevice);
    const wsOtherDevice = await connectOperatorWithNewDevice(["operator.write"]);

    try {
      const nodeId = await getConnectedNodeId(wsApprover);

      const approvalId = await requestAllowOnceApproval(wsApprover, "echo hi", nodeId);
      // Separate caller connection simulates per-call clients.
      const invoke = await rpcReq(wsCaller, "node.invoke", {
        nodeId,
        command: "system.run",
        params: {
          command: ["echo", "hi"],
          rawCommand: "echo hi",
          runId: approvalId,
          approved: true,
          approvalDecision: "allow-always",
          injected: "nope",
        },
        idempotencyKey: crypto.randomUUID(),
      });
      expect(invoke.ok).toBe(true);
      expect(lastInvokeParams).toBeTruthy();
      expect(lastInvokeParams?.["approved"]).toBe(true);
      expect(lastInvokeParams?.["approvalDecision"]).toBe("allow-once");
      expect(lastInvokeParams?.["injected"]).toBeUndefined();

      const replayApprovalId = await requestAllowOnceApproval(wsApprover, "echo hi", nodeId);
      const invokeCountBeforeReplay = invokeCount;
      const replay = await rpcReq(wsOtherDevice, "node.invoke", {
        nodeId,
        command: "system.run",
        params: {
          command: ["echo", "hi"],
          rawCommand: "echo hi",
          runId: replayApprovalId,
          approved: true,
          approvalDecision: "allow-once",
        },
        idempotencyKey: crypto.randomUUID(),
      });
      expect(replay.ok).toBe(false);
      expect(replay.error?.message ?? "").toContain("not valid for this device");
      await expectNoForwardedInvoke(() => invokeCount > invokeCountBeforeReplay);
    } finally {
      wsApprover.close();
      wsCaller.close();
      wsOtherDevice.close();
      node.stop();
    }
  });

  test("blocks cross-node replay on same device", async () => {
    const invokeCounts = new Map<string, number>();
    const onInvoke = (payload: unknown) => {
      const obj = payload as { nodeId?: unknown };
      const nodeId = typeof obj?.nodeId === "string" ? obj.nodeId : "";
      if (!nodeId) {
        return;
      }
      invokeCounts.set(nodeId, (invokeCounts.get(nodeId) ?? 0) + 1);
    };
    const nodeA = await connectLinuxNode(onInvoke, createDeviceIdentity());
    const nodeB = await connectLinuxNode(onInvoke, createDeviceIdentity());

    const sharedOperatorDevice = createDeviceIdentity();
    const wsApprover = await connectOperatorWithDevice(
      ["operator.write", "operator.approvals"],
      sharedOperatorDevice,
    );
    const wsCaller = await connectOperatorWithDevice(["operator.write"], sharedOperatorDevice);

    try {
      await expect
        .poll(async () => (await getConnectedNodeIds(wsApprover)).length, {
          timeout: 3_000,
          interval: 50,
        })
        .toBeGreaterThanOrEqual(2);
      const connectedNodeIds = await getConnectedNodeIds(wsApprover);
      const approvedNodeId = connectedNodeIds[0] ?? "";
      const replayNodeId = connectedNodeIds.find((id) => id !== approvedNodeId) ?? "";
      expect(approvedNodeId).toBeTruthy();
      expect(replayNodeId).toBeTruthy();

      const approvalId = await requestAllowOnceApproval(wsApprover, "echo hi", approvedNodeId);
      const beforeReplayApprovedNode = invokeCounts.get(approvedNodeId) ?? 0;
      const beforeReplayOtherNode = invokeCounts.get(replayNodeId) ?? 0;
      const replay = await rpcReq(wsCaller, "node.invoke", {
        nodeId: replayNodeId,
        command: "system.run",
        params: {
          command: ["echo", "hi"],
          rawCommand: "echo hi",
          runId: approvalId,
          approved: true,
          approvalDecision: "allow-once",
        },
        idempotencyKey: crypto.randomUUID(),
      });
      expect(replay.ok).toBe(false);
      expect(replay.error?.message ?? "").toContain("not valid for this node");
      await expectNoForwardedInvoke(
        () =>
          (invokeCounts.get(approvedNodeId) ?? 0) > beforeReplayApprovedNode ||
          (invokeCounts.get(replayNodeId) ?? 0) > beforeReplayOtherNode,
      );
    } finally {
      wsApprover.close();
      wsCaller.close();
      nodeA.stop();
      nodeB.stop();
    }
  });
});
