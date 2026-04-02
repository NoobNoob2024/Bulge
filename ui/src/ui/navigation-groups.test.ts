import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type NavigationModule = typeof import("./navigation.ts");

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

describe("TAB_GROUPS", () => {
  let navigation: NavigationModule;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createStorageMock());
    vi.stubGlobal("navigator", { language: "en-US" } as Navigator);
    navigation = await import("./navigation.ts");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("only exposes the reduced workspace tabs in the sidebar", () => {
    const workspace = navigation.TAB_GROUPS.find((group) => group.label === "workspace");
    expect(workspace?.tabs).toEqual(["chat", "usage", "connect", "connector"]);
  });

  it("does not publish retired operator routes", () => {
    expect(navigation.tabFromPath("/channels")).toBeNull();
    expect(navigation.tabFromPath("/instances")).toBeNull();
    expect(navigation.tabFromPath("/skills")).toBeNull();
    expect(navigation.tabFromPath("/agents")).toBeNull();
  });
});
