import { describe, expect, it } from "vitest";
import {
  ensureOpenClawExecMarkerOnProcess,
  markOpenClawExecEnv,
  BULGE_CLI_ENV_VALUE,
  BULGE_CLI_ENV_VAR,
} from "./bulge-exec-env.js";

describe("markOpenClawExecEnv", () => {
  it("returns a cloned env object with the exec marker set", () => {
    const env = { PATH: "/usr/bin", BULGE_CLI: "0" };
    const marked = markOpenClawExecEnv(env);

    expect(marked).toEqual({
      PATH: "/usr/bin",
      BULGE_CLI: BULGE_CLI_ENV_VALUE,
    });
    expect(marked).not.toBe(env);
    expect(env.BULGE_CLI).toBe("0");
  });
});

describe("ensureOpenClawExecMarkerOnProcess", () => {
  it("mutates and returns the provided process env", () => {
    const env: NodeJS.ProcessEnv = { PATH: "/usr/bin" };

    expect(ensureOpenClawExecMarkerOnProcess(env)).toBe(env);
    expect(env[BULGE_CLI_ENV_VAR]).toBe(BULGE_CLI_ENV_VALUE);
  });

  it("defaults to mutating process.env when no env object is provided", () => {
    const previous = process.env[BULGE_CLI_ENV_VAR];
    delete process.env[BULGE_CLI_ENV_VAR];

    try {
      expect(ensureOpenClawExecMarkerOnProcess()).toBe(process.env);
      expect(process.env[BULGE_CLI_ENV_VAR]).toBe(BULGE_CLI_ENV_VALUE);
    } finally {
      if (previous === undefined) {
        delete process.env[BULGE_CLI_ENV_VAR];
      } else {
        process.env[BULGE_CLI_ENV_VAR] = previous;
      }
    }
  });
});
