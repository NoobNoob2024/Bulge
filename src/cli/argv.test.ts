import { describe, expect, it } from "vitest";
import {
  buildParseArgv,
  getFlagValue,
  getCommandPath,
  getCommandPositionalsWithRootOptions,
  getCommandPathWithRootOptions,
  getPrimaryCommand,
  getPositiveIntFlagValue,
  getVerboseFlag,
  hasHelpOrVersion,
  hasFlag,
  isRootHelpInvocation,
  isRootVersionInvocation,
  shouldMigrateState,
  shouldMigrateStateFromPath,
} from "./argv.js";

describe("argv helpers", () => {
  it.each([
    {
      name: "help flag",
      argv: ["node", "bulge", "--help"],
      expected: true,
    },
    {
      name: "version flag",
      argv: ["node", "bulge", "-V"],
      expected: true,
    },
    {
      name: "normal command",
      argv: ["node", "bulge", "status"],
      expected: false,
    },
    {
      name: "root -v alias",
      argv: ["node", "bulge", "-v"],
      expected: true,
    },
    {
      name: "root -v alias with profile",
      argv: ["node", "bulge", "--profile", "work", "-v"],
      expected: true,
    },
    {
      name: "root -v alias with log-level",
      argv: ["node", "bulge", "--log-level", "debug", "-v"],
      expected: true,
    },
    {
      name: "subcommand -v should not be treated as version",
      argv: ["node", "bulge", "acp", "-v"],
      expected: false,
    },
    {
      name: "root -v alias with equals profile",
      argv: ["node", "bulge", "--profile=work", "-v"],
      expected: true,
    },
    {
      name: "subcommand path after global root flags should not be treated as version",
      argv: ["node", "bulge", "--dev", "skills", "list", "-v"],
      expected: false,
    },
  ])("detects help/version flags: $name", ({ argv, expected }) => {
    expect(hasHelpOrVersion(argv)).toBe(expected);
  });

  it.each([
    {
      name: "root --version",
      argv: ["node", "bulge", "--version"],
      expected: true,
    },
    {
      name: "root -V",
      argv: ["node", "bulge", "-V"],
      expected: true,
    },
    {
      name: "root -v alias with profile",
      argv: ["node", "bulge", "--profile", "work", "-v"],
      expected: true,
    },
    {
      name: "subcommand version flag",
      argv: ["node", "bulge", "status", "--version"],
      expected: false,
    },
    {
      name: "unknown root flag with version",
      argv: ["node", "bulge", "--unknown", "--version"],
      expected: false,
    },
  ])("detects root-only version invocations: $name", ({ argv, expected }) => {
    expect(isRootVersionInvocation(argv)).toBe(expected);
  });

  it.each([
    {
      name: "root --help",
      argv: ["node", "bulge", "--help"],
      expected: true,
    },
    {
      name: "root -h",
      argv: ["node", "bulge", "-h"],
      expected: true,
    },
    {
      name: "root --help with profile",
      argv: ["node", "bulge", "--profile", "work", "--help"],
      expected: true,
    },
    {
      name: "subcommand --help",
      argv: ["node", "bulge", "status", "--help"],
      expected: false,
    },
    {
      name: "help before subcommand token",
      argv: ["node", "bulge", "--help", "status"],
      expected: false,
    },
    {
      name: "help after -- terminator",
      argv: ["node", "bulge", "nodes", "run", "--", "git", "--help"],
      expected: false,
    },
    {
      name: "unknown root flag before help",
      argv: ["node", "bulge", "--unknown", "--help"],
      expected: false,
    },
    {
      name: "unknown root flag after help",
      argv: ["node", "bulge", "--help", "--unknown"],
      expected: false,
    },
  ])("detects root-only help invocations: $name", ({ argv, expected }) => {
    expect(isRootHelpInvocation(argv)).toBe(expected);
  });

  it.each([
    {
      name: "single command with trailing flag",
      argv: ["node", "bulge", "status", "--json"],
      expected: ["status"],
    },
    {
      name: "two-part command",
      argv: ["node", "bulge", "agents", "list"],
      expected: ["agents", "list"],
    },
    {
      name: "terminator cuts parsing",
      argv: ["node", "bulge", "status", "--", "ignored"],
      expected: ["status"],
    },
  ])("extracts command path: $name", ({ argv, expected }) => {
    expect(getCommandPath(argv, 2)).toEqual(expected);
  });

  it("extracts command path while skipping known root option values", () => {
    expect(
      getCommandPathWithRootOptions(
        ["node", "bulge", "--profile", "work", "--no-color", "config", "validate"],
        2,
      ),
    ).toEqual(["config", "validate"]);
  });

  it("extracts routed config get positionals with interleaved root options", () => {
    expect(
      getCommandPositionalsWithRootOptions(
        ["node", "bulge", "config", "get", "--log-level", "debug", "update.channel", "--json"],
        {
          commandPath: ["config", "get"],
          booleanFlags: ["--json"],
        },
      ),
    ).toEqual(["update.channel"]);
  });

  it("extracts routed config unset positionals with interleaved root options", () => {
    expect(
      getCommandPositionalsWithRootOptions(
        ["node", "bulge", "config", "unset", "--profile", "work", "update.channel"],
        {
          commandPath: ["config", "unset"],
        },
      ),
    ).toEqual(["update.channel"]);
  });

  it("returns null when routed command sees unknown options", () => {
    expect(
      getCommandPositionalsWithRootOptions(
        ["node", "bulge", "config", "get", "--mystery", "value", "update.channel"],
        {
          commandPath: ["config", "get"],
          booleanFlags: ["--json"],
        },
      ),
    ).toBeNull();
  });

  it.each([
    {
      name: "returns first command token",
      argv: ["node", "bulge", "agents", "list"],
      expected: "agents",
    },
    {
      name: "returns null when no command exists",
      argv: ["node", "bulge"],
      expected: null,
    },
    {
      name: "skips known root option values",
      argv: ["node", "bulge", "--log-level", "debug", "status"],
      expected: "status",
    },
  ])("returns primary command: $name", ({ argv, expected }) => {
    expect(getPrimaryCommand(argv)).toBe(expected);
  });

  it.each([
    {
      name: "detects flag before terminator",
      argv: ["node", "bulge", "status", "--json"],
      flag: "--json",
      expected: true,
    },
    {
      name: "ignores flag after terminator",
      argv: ["node", "bulge", "--", "--json"],
      flag: "--json",
      expected: false,
    },
  ])("parses boolean flags: $name", ({ argv, flag, expected }) => {
    expect(hasFlag(argv, flag)).toBe(expected);
  });

  it.each([
    {
      name: "value in next token",
      argv: ["node", "bulge", "status", "--timeout", "5000"],
      expected: "5000",
    },
    {
      name: "value in equals form",
      argv: ["node", "bulge", "status", "--timeout=2500"],
      expected: "2500",
    },
    {
      name: "missing value",
      argv: ["node", "bulge", "status", "--timeout"],
      expected: null,
    },
    {
      name: "next token is another flag",
      argv: ["node", "bulge", "status", "--timeout", "--json"],
      expected: null,
    },
    {
      name: "flag appears after terminator",
      argv: ["node", "bulge", "--", "--timeout=99"],
      expected: undefined,
    },
  ])("extracts flag values: $name", ({ argv, expected }) => {
    expect(getFlagValue(argv, "--timeout")).toBe(expected);
  });

  it("parses verbose flags", () => {
    expect(getVerboseFlag(["node", "bulge", "status", "--verbose"])).toBe(true);
    expect(getVerboseFlag(["node", "bulge", "status", "--debug"])).toBe(false);
    expect(getVerboseFlag(["node", "bulge", "status", "--debug"], { includeDebug: true })).toBe(
      true,
    );
  });

  it.each([
    {
      name: "missing flag",
      argv: ["node", "bulge", "status"],
      expected: undefined,
    },
    {
      name: "missing value",
      argv: ["node", "bulge", "status", "--timeout"],
      expected: null,
    },
    {
      name: "valid positive integer",
      argv: ["node", "bulge", "status", "--timeout", "5000"],
      expected: 5000,
    },
    {
      name: "invalid integer",
      argv: ["node", "bulge", "status", "--timeout", "nope"],
      expected: undefined,
    },
  ])("parses positive integer flag values: $name", ({ argv, expected }) => {
    expect(getPositiveIntFlagValue(argv, "--timeout")).toBe(expected);
  });

  it("builds parse argv from raw args", () => {
    const cases = [
      {
        rawArgs: ["node", "bulge", "status"],
        expected: ["node", "bulge", "status"],
      },
      {
        rawArgs: ["node-22", "bulge", "status"],
        expected: ["node-22", "bulge", "status"],
      },
      {
        rawArgs: ["node-22.2.0.exe", "bulge", "status"],
        expected: ["node-22.2.0.exe", "bulge", "status"],
      },
      {
        rawArgs: ["node-22.2", "bulge", "status"],
        expected: ["node-22.2", "bulge", "status"],
      },
      {
        rawArgs: ["node-22.2.exe", "bulge", "status"],
        expected: ["node-22.2.exe", "bulge", "status"],
      },
      {
        rawArgs: ["/usr/bin/node-22.2.0", "bulge", "status"],
        expected: ["/usr/bin/node-22.2.0", "bulge", "status"],
      },
      {
        rawArgs: ["node24", "bulge", "status"],
        expected: ["node24", "bulge", "status"],
      },
      {
        rawArgs: ["/usr/bin/node24", "bulge", "status"],
        expected: ["/usr/bin/node24", "bulge", "status"],
      },
      {
        rawArgs: ["node24.exe", "bulge", "status"],
        expected: ["node24.exe", "bulge", "status"],
      },
      {
        rawArgs: ["nodejs", "bulge", "status"],
        expected: ["nodejs", "bulge", "status"],
      },
      {
        rawArgs: ["node-dev", "bulge", "status"],
        expected: ["node", "bulge", "node-dev", "bulge", "status"],
      },
      {
        rawArgs: ["bulge", "status"],
        expected: ["node", "bulge", "status"],
      },
      {
        rawArgs: ["bun", "src/entry.ts", "status"],
        expected: ["bun", "src/entry.ts", "status"],
      },
    ] as const;

    for (const testCase of cases) {
      const parsed = buildParseArgv({
        programName: "bulge",
        rawArgs: [...testCase.rawArgs],
      });
      expect(parsed).toEqual([...testCase.expected]);
    }
  });

  it("builds parse argv from fallback args", () => {
    const fallbackArgv = buildParseArgv({
      programName: "bulge",
      fallbackArgv: ["status"],
    });
    expect(fallbackArgv).toEqual(["node", "bulge", "status"]);
  });

  it("decides when to migrate state", () => {
    const nonMutatingArgv = [
      ["node", "bulge", "status"],
      ["node", "bulge", "health"],
      ["node", "bulge", "sessions"],
      ["node", "bulge", "config", "get", "update"],
      ["node", "bulge", "config", "unset", "update"],
      ["node", "bulge", "models", "list"],
      ["node", "bulge", "models", "status"],
      ["node", "bulge", "memory", "status"],
      ["node", "bulge", "agent", "--message", "hi"],
    ] as const;
    const mutatingArgv = [
      ["node", "bulge", "agents", "list"],
      ["node", "bulge", "message", "send"],
    ] as const;

    for (const argv of nonMutatingArgv) {
      expect(shouldMigrateState([...argv])).toBe(false);
    }
    for (const argv of mutatingArgv) {
      expect(shouldMigrateState([...argv])).toBe(true);
    }
  });

  it.each([
    { path: ["status"], expected: false },
    { path: ["config", "get"], expected: false },
    { path: ["models", "status"], expected: false },
    { path: ["agents", "list"], expected: true },
  ])("reuses command path for migrate state decisions: $path", ({ path, expected }) => {
    expect(shouldMigrateStateFromPath(path)).toBe(expected);
  });
});
