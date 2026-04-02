import { describe, expect, it } from "vitest";
import { resolveAuthProfileEligibility, resolveAuthProfileOrder } from "./order.js";
import type { AuthProfileStore } from "./types.js";

describe("resolveAuthProfileOrder", () => {
  it("accepts base-provider credentials for volcengine-plan auth lookup", () => {
    const store: AuthProfileStore = {
      version: 1,
      profiles: {
        "volcengine:default": {
          type: "api_key",
          provider: "volcengine",
          key: "sk-test",
        },
      },
    };

    const order = resolveAuthProfileOrder({
      store,
      provider: "volcengine-plan",
    });

    expect(order).toEqual(["volcengine:default"]);
  });

  it("rejects openai-codex oauth profiles that lack api.responses.write for openai auth", () => {
    const accessPayload = Buffer.from(
      JSON.stringify({ scp: ["openid", "offline_access", "api.connectors.read"] }),
      "utf8",
    ).toString("base64url");
    const store: AuthProfileStore = {
      version: 1,
      profiles: {
        "openai-codex:default": {
          type: "oauth",
          provider: "openai-codex",
          access: `header.${accessPayload}.sig`,
          refresh: "refresh-token",
          expires: Date.now() + 60_000,
        },
      },
    };

    expect(
      resolveAuthProfileEligibility({
        store,
        provider: "openai",
        profileId: "openai-codex:default",
      }),
    ).toEqual({ eligible: false, reasonCode: "scope_missing" });
    expect(
      resolveAuthProfileOrder({
        store,
        provider: "openai",
      }),
    ).toEqual([]);
  });
});
