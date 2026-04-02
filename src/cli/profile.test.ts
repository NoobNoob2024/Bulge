import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatCliCommand } from "./command-format.js";
import { applyCliProfileEnv, parseCliProfileArgs } from "./profile.js";

describe("parseCliProfileArgs", () => {
  it("leaves gateway --dev for subcommands", () => {
    const res = parseCliProfileArgs([
      "node",
      "bulge",
      "gateway",
      "--dev",
      "--allow-unconfigured",
    ]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBeNull();
    expect(res.argv).toEqual(["node", "bulge", "gateway", "--dev", "--allow-unconfigured"]);
  });

  it("still accepts global --dev before subcommand", () => {
    const res = parseCliProfileArgs(["node", "bulge", "--dev", "gateway"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("dev");
    expect(res.argv).toEqual(["node", "bulge", "gateway"]);
  });

  it("parses --profile value and strips it", () => {
    const res = parseCliProfileArgs(["node", "bulge", "--profile", "work", "status"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("work");
    expect(res.argv).toEqual(["node", "bulge", "status"]);
  });

  it("rejects missing profile value", () => {
    const res = parseCliProfileArgs(["node", "bulge", "--profile"]);
    expect(res.ok).toBe(false);
  });

  it.each([
    ["--dev first", ["node", "bulge", "--dev", "--profile", "work", "status"]],
    ["--profile first", ["node", "bulge", "--profile", "work", "--dev", "status"]],
  ])("rejects combining --dev with --profile (%s)", (_name, argv) => {
    const res = parseCliProfileArgs(argv);
    expect(res.ok).toBe(false);
  });
});

describe("applyCliProfileEnv", () => {
  it("fills env defaults for dev profile", () => {
    const env: Record<string, string | undefined> = {};
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    const expectedStateDir = path.join(path.resolve("/home/peter"), ".bulge-dev");
    expect(env.BULGE_PROFILE).toBe("dev");
    expect(env.BULGE_STATE_DIR).toBe(expectedStateDir);
    expect(env.BULGE_CONFIG_PATH).toBe(path.join(expectedStateDir, "bulge.json"));
    expect(env.BULGE_GATEWAY_PORT).toBe("19001");
  });

  it("does not override explicit env values", () => {
    const env: Record<string, string | undefined> = {
      BULGE_STATE_DIR: "/custom",
      BULGE_GATEWAY_PORT: "19099",
    };
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    expect(env.BULGE_STATE_DIR).toBe("/custom");
    expect(env.BULGE_GATEWAY_PORT).toBe("19099");
    expect(env.BULGE_CONFIG_PATH).toBe(path.join("/custom", "bulge.json"));
  });

  it("uses BULGE_HOME when deriving profile state dir", () => {
    const env: Record<string, string | undefined> = {
      BULGE_HOME: "/srv/bulge-home",
      HOME: "/home/other",
    };
    applyCliProfileEnv({
      profile: "work",
      env,
      homedir: () => "/home/fallback",
    });

    const resolvedHome = path.resolve("/srv/bulge-home");
    expect(env.BULGE_STATE_DIR).toBe(path.join(resolvedHome, ".bulge-work"));
    expect(env.BULGE_CONFIG_PATH).toBe(
      path.join(resolvedHome, ".bulge-work", "bulge.json"),
    );
  });
});

describe("formatCliCommand", () => {
  it.each([
    {
      name: "no profile is set",
      cmd: "bulge doctor --fix",
      env: {},
      expected: "bulge doctor --fix",
    },
    {
      name: "profile is default",
      cmd: "bulge doctor --fix",
      env: { BULGE_PROFILE: "default" },
      expected: "bulge doctor --fix",
    },
    {
      name: "profile is Default (case-insensitive)",
      cmd: "bulge doctor --fix",
      env: { BULGE_PROFILE: "Default" },
      expected: "bulge doctor --fix",
    },
    {
      name: "profile is invalid",
      cmd: "bulge doctor --fix",
      env: { BULGE_PROFILE: "bad profile" },
      expected: "bulge doctor --fix",
    },
    {
      name: "--profile is already present",
      cmd: "bulge --profile work doctor --fix",
      env: { BULGE_PROFILE: "work" },
      expected: "bulge --profile work doctor --fix",
    },
    {
      name: "--dev is already present",
      cmd: "bulge --dev doctor",
      env: { BULGE_PROFILE: "dev" },
      expected: "bulge --dev doctor",
    },
  ])("returns command unchanged when $name", ({ cmd, env, expected }) => {
    expect(formatCliCommand(cmd, env)).toBe(expected);
  });

  it("inserts --profile flag when profile is set", () => {
    expect(formatCliCommand("bulge doctor --fix", { BULGE_PROFILE: "work" })).toBe(
      "bulge --profile work doctor --fix",
    );
  });

  it("trims whitespace from profile", () => {
    expect(formatCliCommand("bulge doctor --fix", { BULGE_PROFILE: "  jbbulge  " })).toBe(
      "bulge --profile jbbulge doctor --fix",
    );
  });

  it("handles command with no args after bulge", () => {
    expect(formatCliCommand("bulge", { BULGE_PROFILE: "test" })).toBe(
      "bulge --profile test",
    );
  });

  it("handles pnpm wrapper", () => {
    expect(formatCliCommand("pnpm bulge doctor", { BULGE_PROFILE: "work" })).toBe(
      "pnpm bulge --profile work doctor",
    );
  });
});
