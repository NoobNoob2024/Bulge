import { Command } from "commander";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCliRuntimeCapture } from "./test-runtime-capture.js";

const callGatewayFromCli = vi.fn();
const runSecretsAudit = vi.fn();
const resolveSecretsAuditExitCode = vi.fn();
const runSecretsConfigureInteractive = vi.fn();
const runSecretsApply = vi.fn();
const confirm = vi.fn();
const writeLocalVaultFile = vi.fn();
const setLocalVaultValue = vi.fn();
const deleteLocalVaultValue = vi.fn();
const listLocalVaultIds = vi.fn();

const { defaultRuntime, runtimeLogs, runtimeErrors, resetRuntimeCapture } =
  createCliRuntimeCapture();

vi.mock("./gateway-rpc.js", () => ({
  addGatewayClientOptions: (cmd: Command) => cmd,
  callGatewayFromCli: (method: string, opts: unknown, params?: unknown, extra?: unknown) =>
    callGatewayFromCli(method, opts, params, extra),
}));

vi.mock("../runtime.js", () => ({
  defaultRuntime,
}));

vi.mock("../secrets/audit.js", () => ({
  runSecretsAudit: () => runSecretsAudit(),
  resolveSecretsAuditExitCode: (report: unknown, check: boolean) =>
    resolveSecretsAuditExitCode(report, check),
}));

vi.mock("../secrets/configure.js", () => ({
  runSecretsConfigureInteractive: (options: unknown) => runSecretsConfigureInteractive(options),
}));

vi.mock("../secrets/apply.js", () => ({
  runSecretsApply: (options: unknown) => runSecretsApply(options),
}));

vi.mock("@clack/prompts", () => ({
  confirm: (options: unknown) => confirm(options),
}));

vi.mock("../core/security/local-vault.js", () => ({
  writeLocalVaultFile: (options: unknown) => writeLocalVaultFile(options),
  setLocalVaultValue: (options: unknown) => setLocalVaultValue(options),
  deleteLocalVaultValue: (options: unknown) => deleteLocalVaultValue(options),
  listLocalVaultIds: (options: unknown) => listLocalVaultIds(options),
}));

const { registerSecretsCli } = await import("../gnu-interact/secrets/command.js");

describe("secrets CLI", () => {
  const createProgram = () => {
    const program = new Command();
    program.exitOverride();
    registerSecretsCli(program);
    return program;
  };

  beforeEach(() => {
    resetRuntimeCapture();
    callGatewayFromCli.mockReset();
    runSecretsAudit.mockReset();
    resolveSecretsAuditExitCode.mockReset();
    runSecretsConfigureInteractive.mockReset();
    runSecretsApply.mockReset();
    confirm.mockReset();
    writeLocalVaultFile.mockReset();
    setLocalVaultValue.mockReset();
    deleteLocalVaultValue.mockReset();
    listLocalVaultIds.mockReset();
  });

  it("calls secrets.reload and prints human output", async () => {
    callGatewayFromCli.mockResolvedValue({ ok: true, warningCount: 1 });
    await createProgram().parseAsync(["secrets", "reload"], { from: "user" });
    expect(callGatewayFromCli).toHaveBeenCalledWith(
      "secrets.reload",
      expect.anything(),
      undefined,
      expect.objectContaining({ expectFinal: false }),
    );
    expect(runtimeLogs.at(-1)).toBe("Secrets reloaded with 1 warning(s).");
    expect(runtimeErrors).toHaveLength(0);
  });

  it("prints JSON when requested", async () => {
    callGatewayFromCli.mockResolvedValue({ ok: true, warningCount: 0 });
    await createProgram().parseAsync(["secrets", "reload", "--json"], { from: "user" });
    expect(runtimeLogs.at(-1)).toContain('"ok": true');
  });

  it("runs secrets audit and exits via check code", async () => {
    runSecretsAudit.mockResolvedValue({
      version: 1,
      status: "findings",
      filesScanned: [],
      summary: {
        plaintextCount: 1,
        unresolvedRefCount: 0,
        shadowedRefCount: 0,
        legacyResidueCount: 0,
      },
      findings: [],
    });
    resolveSecretsAuditExitCode.mockReturnValue(1);

    await expect(
      createProgram().parseAsync(["secrets", "audit", "--check"], { from: "user" }),
    ).rejects.toBeTruthy();
    expect(runSecretsAudit).toHaveBeenCalled();
    expect(resolveSecretsAuditExitCode).toHaveBeenCalledWith(expect.anything(), true);
  });

  it("runs secrets configure then apply when confirmed", async () => {
    runSecretsConfigureInteractive.mockResolvedValue({
      plan: {
        version: 1,
        protocolVersion: 1,
        generatedAt: "2026-02-26T00:00:00.000Z",
        generatedBy: "bulge secrets configure",
        targets: [
          {
            type: "skills.entries.apiKey",
            path: "skills.entries.qa-secret-test.apiKey",
            pathSegments: ["skills", "entries", "qa-secret-test", "apiKey"],
            ref: {
              source: "env",
              provider: "default",
              id: "QA_SECRET_TEST_API_KEY",
            },
          },
        ],
      },
      preflight: {
        mode: "dry-run",
        changed: true,
        changedFiles: ["/tmp/bulge.json"],
        warningCount: 0,
        warnings: [],
      },
    });
    confirm.mockResolvedValue(true);
    runSecretsApply.mockResolvedValue({
      mode: "write",
      changed: true,
      changedFiles: ["/tmp/bulge.json"],
      warningCount: 0,
      warnings: [],
    });

    await createProgram().parseAsync(["secrets", "configure"], { from: "user" });
    expect(runSecretsConfigureInteractive).toHaveBeenCalled();
    expect(runSecretsApply).toHaveBeenCalledWith(
      expect.objectContaining({
        write: true,
        plan: expect.objectContaining({
          targets: expect.arrayContaining([
            expect.objectContaining({
              type: "skills.entries.apiKey",
              path: "skills.entries.qa-secret-test.apiKey",
            }),
          ]),
        }),
      }),
    );
    expect(runtimeLogs.at(-1)).toContain("Secrets applied");
  });

  it("forwards --agent to secrets configure", async () => {
    runSecretsConfigureInteractive.mockResolvedValue({
      plan: {
        version: 1,
        protocolVersion: 1,
        generatedAt: "2026-02-26T00:00:00.000Z",
        generatedBy: "bulge secrets configure",
        targets: [],
      },
      preflight: {
        mode: "dry-run",
        changed: false,
        changedFiles: [],
        warningCount: 0,
        warnings: [],
      },
    });
    confirm.mockResolvedValue(false);

    await createProgram().parseAsync(["secrets", "configure", "--agent", "ops"], { from: "user" });
    expect(runSecretsConfigureInteractive).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: "ops",
      }),
    );
  });

  it("initializes an encrypted vault file", async () => {
    writeLocalVaultFile.mockResolvedValue(undefined);
    await createProgram().parseAsync(
      ["secrets", "vault", "init", "--path", "/tmp/vault.json"],
      { from: "user" },
    );
    expect(writeLocalVaultFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/tmp/vault.json",
        values: {},
      }),
    );
  });

  it("stores a secret in the encrypted vault", async () => {
    setLocalVaultValue.mockResolvedValue({ changed: true, ids: ["openai/api-key"] });
    await createProgram().parseAsync(
      [
        "secrets",
        "vault",
        "set",
        "--path",
        "/tmp/vault.json",
        "--id",
        "openai/api-key",
        "--value",
        "sk-secret-value",
      ],
      { from: "user" },
    );
    expect(setLocalVaultValue).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/tmp/vault.json",
        id: "openai/api-key",
        value: "sk-secret-value",
      }),
    );
  });

  it("lists ids from the encrypted vault", async () => {
    listLocalVaultIds.mockResolvedValue(["openai/api-key", "user/pin"]);
    await createProgram().parseAsync(
      ["secrets", "vault", "list-ids", "--path", "/tmp/vault.json"],
      { from: "user" },
    );
    expect(runtimeLogs).toContain("openai/api-key");
    expect(runtimeLogs).toContain("user/pin");
  });

  it("deletes a secret from the encrypted vault", async () => {
    deleteLocalVaultValue.mockResolvedValue({ changed: true, ids: [] });
    await createProgram().parseAsync(
      ["secrets", "vault", "delete", "--path", "/tmp/vault.json", "--id", "openai/api-key"],
      { from: "user" },
    );
    expect(deleteLocalVaultValue).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/tmp/vault.json",
        id: "openai/api-key",
      }),
    );
  });
});
