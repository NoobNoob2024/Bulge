import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function createStorageMock(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function setTestLocation(params: { protocol: string; host: string; pathname: string }) {
  if (typeof window !== "undefined" && window.history?.replaceState) {
    window.history.replaceState({}, "", params.pathname);
    return;
  }
  vi.stubGlobal("location", {
    protocol: params.protocol,
    host: params.host,
    pathname: params.pathname,
  } as Location);
}

function setControlUiBasePath(value: string | undefined) {
  if (typeof window === "undefined") {
    vi.stubGlobal(
      "window",
      value == null
        ? ({} as Window & typeof globalThis)
        : ({ __BULGE_CONTROL_UI_BASE_PATH__: value } as Window & typeof globalThis),
    );
    return;
  }
  if (value == null) {
    delete window.__BULGE_CONTROL_UI_BASE_PATH__;
    return;
  }
  Object.defineProperty(window, "__BULGE_CONTROL_UI_BASE_PATH__", {
    value,
    writable: true,
    configurable: true,
  });
}

function expectedGatewayUrl(basePath: string): string {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}${basePath}`;
}

describe("loadSettings default gateway URL derivation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_BULGE_GATEWAY_URL", "");
    vi.stubEnv("VITE_BULGE_GATEWAY_TOKEN", "");
    vi.stubGlobal("localStorage", createStorageMock());
    vi.stubGlobal("sessionStorage", createStorageMock());
    vi.stubGlobal("navigator", { language: "en-US" } as Navigator);
    localStorage.clear();
    sessionStorage.clear();
    setControlUiBasePath(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    setControlUiBasePath(undefined);
    vi.unstubAllGlobals();
  });

  it("uses configured base path and normalizes trailing slash", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/ignored/path",
    });
    setControlUiBasePath(" /bulge/ ");

    const { loadSettings } = await import("./storage.ts");
    expect(loadSettings().gatewayUrl).toBe(expectedGatewayUrl("/bulge"));
  });

  it("prefills dev gateway auth from vite env without persisting it", async () => {
    vi.stubEnv("VITE_BULGE_GATEWAY_URL", "ws://127.0.0.1:19001");
    vi.stubEnv("VITE_BULGE_GATEWAY_TOKEN", "dev-gateway-token");
    setTestLocation({
      protocol: "http:",
      host: "127.0.0.1:5173",
      pathname: "/",
    });

    const { loadSettings } = await import("./storage.ts");
    expect(loadSettings()).toMatchObject({
      gatewayUrl: "ws://127.0.0.1:19001",
      token: "dev-gateway-token",
    });
    expect(localStorage.length).toBe(0);
  });

  it("infers base path from nested pathname when configured base path is not set", async () => {
    setTestLocation({
      protocol: "http:",
      host: "gateway.example:18789",
      pathname: "/apps/bulge/chat",
    });

    const { loadSettings } = await import("./storage.ts");
    expect(loadSettings().gatewayUrl).toBe(expectedGatewayUrl("/apps/bulge"));
  });

  it("ignores legacy persisted tokens and legacy unscoped settings", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });
    sessionStorage.setItem("bulge.control.token.v1", "legacy-session-token");
    localStorage.setItem(
      "bulge.control.settings.v1",
      JSON.stringify({
        gatewayUrl: "wss://gateway.example:8443/bulge",
        token: "persisted-token",
        sessionKey: "agent",
      }),
    );

    const { loadSettings } = await import("./storage.ts");
    expect(loadSettings()).toMatchObject({
      gatewayUrl: expectedGatewayUrl(""),
      token: "",
      sessionKey: "main",
    });
    expect(localStorage.getItem("bulge.control.settings.v1")).not.toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("loads the current-tab token from sessionStorage", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { loadSettings, saveSettings } = await import("./storage.ts");
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "session-token",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });

    expect(loadSettings()).toMatchObject({
      gatewayUrl: expectedGatewayUrl(""),
      token: "",
    });
  });

  it("does not reuse a session token for a different gatewayUrl", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { loadSettings, saveSettings } = await import("./storage.ts");
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "gateway-a-token",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });

    expect(loadSettings()).toMatchObject({
      gatewayUrl: expectedGatewayUrl(""),
      token: "",
    });
  });

  it("does not persist gateway tokens when saving settings", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { loadSettings, saveSettings } = await import("./storage.ts");
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "memory-only-token",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });
    expect(loadSettings()).toMatchObject({
      gatewayUrl: expectedGatewayUrl(""),
      token: "",
    });

    expect(
      JSON.parse(
        localStorage.getItem("bulge.control.settings.v1:wss://gateway.example:8443/bulge") ??
          "{}",
      ),
    ).toEqual({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
      sessionsByGateway: {
        "wss://gateway.example:8443/bulge": {
          sessionKey: "main",
          lastActiveSessionKey: "main",
        },
      },
    });
    expect(sessionStorage.length).toBe(1);
  });

  it("clears the current-tab token when saving an empty token", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { loadSettings, saveSettings } = await import("./storage.ts");
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "stale-token",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });

    expect(loadSettings().token).toBe("");
    expect(sessionStorage.length).toBe(0);
  });

  it("persists themeMode and navWidth alongside the selected theme", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { saveSettings } = await import("./storage.ts");
    saveSettings({
      gatewayUrl: "wss://gateway.example:8443/bulge",
      token: "",
      sessionKey: "main",
      lastActiveSessionKey: "main",
      theme: "dash",
      themeMode: "light",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 320,
      navGroupsCollapsed: {},
    });

    expect(
      JSON.parse(
        localStorage.getItem("bulge.control.settings.v1:wss://gateway.example:8443/bulge") ??
          "{}",
      ),
    ).toMatchObject({
      theme: "dash",
      themeMode: "light",
      navWidth: 320,
    });
  });

  it("scopes persisted session selection per gateway", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { loadSettings, saveSettings } = await import("./storage.ts");

    saveSettings({
      gatewayUrl: "wss://gateway-a.example:8443/bulge",
      token: "",
      sessionKey: "agent:test_old:main",
      lastActiveSessionKey: "agent:test_old:main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });

    saveSettings({
      gatewayUrl: "wss://gateway-b.example:8443/bulge",
      token: "",
      sessionKey: "agent:test_new:main",
      lastActiveSessionKey: "agent:test_new:main",
      theme: "claw",
      themeMode: "system",
      chatFocusMode: false,
      chatShowThinking: true,
      chatShowToolCalls: true,
      splitRatio: 0.6,
      navCollapsed: false,
      navWidth: 220,
      navGroupsCollapsed: {},
    });

    const gatewayA = JSON.parse(
      localStorage.getItem("bulge.control.settings.v1:wss://gateway-a.example:8443/bulge") ??
        "{}",
    );
    const gatewayB = JSON.parse(
      localStorage.getItem("bulge.control.settings.v1:wss://gateway-b.example:8443/bulge") ??
        "{}",
    );

    expect(gatewayA).toMatchObject({
      gatewayUrl: "wss://gateway-a.example:8443/bulge",
      sessionsByGateway: {
        "wss://gateway-a.example:8443/bulge": {
          sessionKey: "agent:test_old:main",
          lastActiveSessionKey: "agent:test_old:main",
        },
      },
    });
    expect(gatewayB).toMatchObject({
      gatewayUrl: "wss://gateway-b.example:8443/bulge",
      sessionsByGateway: {
        "wss://gateway-b.example:8443/bulge": {
          sessionKey: "agent:test_new:main",
          lastActiveSessionKey: "agent:test_new:main",
        },
      },
    });
    expect(loadSettings()).toMatchObject({
      gatewayUrl: expectedGatewayUrl(""),
      sessionKey: "main",
      lastActiveSessionKey: "main",
    });
  });

  it("caps persisted session scopes to the most recent gateways", async () => {
    setTestLocation({
      protocol: "https:",
      host: "gateway.example:8443",
      pathname: "/",
    });

    const { saveSettings } = await import("./storage.ts");

    for (let i = 0; i < 12; i += 1) {
      saveSettings({
        gatewayUrl: `wss://gateway-${i}.example:8443/bulge`,
        token: "",
        sessionKey: `agent:test_${i}:main`,
        lastActiveSessionKey: `agent:test_${i}:main`,
        theme: "claw",
        themeMode: "system",
        chatFocusMode: false,
        chatShowThinking: true,
        chatShowToolCalls: true,
        splitRatio: 0.6,
        navCollapsed: false,
        navWidth: 220,
        navGroupsCollapsed: {},
      });
    }

    const persistedKeys = Array.from({ length: 12 }, (_, i) =>
      localStorage.getItem(`bulge.control.settings.v1:wss://gateway-${i}.example:8443/bulge`)
        ? `wss://gateway-${i}.example:8443/bulge`
        : null,
    ).filter((value): value is string => Boolean(value));

    expect(persistedKeys).toHaveLength(12);

    const persisted = JSON.parse(
      localStorage.getItem("bulge.control.settings.v1:wss://gateway-11.example:8443/bulge") ??
        "{}",
    );
    expect(Object.keys(persisted.sessionsByGateway ?? {})).toEqual([
      "wss://gateway-11.example:8443/bulge",
    ]);
  });
});
