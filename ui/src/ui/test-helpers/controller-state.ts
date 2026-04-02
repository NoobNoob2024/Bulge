import { vi } from "vitest";
import type { AssistantRosterState } from "../gnu-interact/surfaces/connector/controllers/assistant-roster.ts";
import type { ChatSessionRosterState } from "../gnu-interact/surfaces/chat/controllers/chat-session-roster.ts";
import type { ConnectorResourceCatalogState } from "../gnu-interact/surfaces/connector/controllers/connector-catalog.ts";
import type { GatewayConnectionHost } from "../gnu-interact/shell/gateway-connection.ts";

export function createAssistantRosterTestState(): {
  state: AssistantRosterState;
  request: ReturnType<typeof vi.fn>;
} {
  const request = vi.fn();
  const state: AssistantRosterState = {
    client: { request } as unknown as AssistantRosterState["client"],
    connected: true,
    assistantRosterLoading: false,
    assistantRosterError: null,
    assistantRoster: null,
    assistantSelectedId: "main",
  };
  return { state, request };
}

export function createConnectorCatalogTestState(): {
  state: ConnectorResourceCatalogState;
  request: ReturnType<typeof vi.fn>;
} {
  const request = vi.fn();
  const state: ConnectorResourceCatalogState = {
    client: { request } as unknown as ConnectorResourceCatalogState["client"],
    connected: true,
    assistantSelectedId: "main",
    assistantRoster: { defaultId: "main", agents: [{ id: "main" }] },
    connectorCatalogLoading: false,
    connectorCatalogLoadingAgentId: null,
    connectorCatalogError: null,
    connectorCatalogResult: null,
    connectorResourceBusyKey: null,
    connectorResourceMessages: {},
  };
  return { state, request };
}

export function createChatSessionRosterTestState(
  request: (method: string, params?: unknown) => Promise<unknown>,
  overrides: Partial<ChatSessionRosterState> = {},
): ChatSessionRosterState {
  return {
    client: { request } as unknown as ChatSessionRosterState["client"],
    connected: true,
    chatSessionRosterLoading: false,
    chatSessionRoster: null,
    chatSessionRosterError: null,
    ...overrides,
  };
}

export function createGatewayConnectionTestHost(
  connectGateway: typeof import("../gnu-interact/shell/gateway-connection.ts").connectGateway,
) {
  return {
    settings: {
      gatewayUrl: "ws://127.0.0.1:18789",
      token: "",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "system",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navGroupsCollapsed: {},
      locale: "en",
    },
    password: "",
    clientInstanceId: "instance-test",
    client: null,
    connected: false,
    hello: null,
    lastError: null,
    lastErrorCode: null,
    eventLogBuffer: [],
    eventLog: [],
    tab: "chat",
    assistantRosterLoading: false,
    assistantRoster: null,
    assistantRosterError: null,
    healthLoading: false,
    healthResult: null,
    healthError: null,
    assistantName: "OpenClaw",
    assistantAvatar: null,
    assistantAgentId: null,
    serverVersion: null,
    sessionKey: "main",
    chatMessages: [],
    chatToolMessages: [],
    chatStreamSegments: [],
    chatStream: null,
    chatStreamStartedAt: null,
    chatRunId: null,
    updateComplete: Promise.resolve(),
    querySelector: vi.fn(() => null),
    style: {} as CSSStyleDeclaration,
    chatScrollFrame: null,
    chatScrollTimeout: null,
    chatHasAutoScrolled: false,
    chatUserNearBottom: true,
    chatNewMessagesBelow: false,
    topbarObserver: null,
    toolStreamById: new Map(),
    toolStreamOrder: [],
    toolStreamSyncTimer: null,
    refreshSessionsAfterChat: new Set<string>(),
    execApprovalQueue: [],
    execApprovalError: null,
    updateAvailable: null,
    pendingGatewayUrl: null,
    pendingGatewayToken: null,
    applySettings(next: GatewayConnectionHost["settings"]) {
      (this as { settings: GatewayConnectionHost["settings"] }).settings = next;
    },
    connect() {
      connectGateway(this as unknown as Parameters<typeof connectGateway>[0]);
    },
  } as unknown as Parameters<typeof connectGateway>[0];
}
