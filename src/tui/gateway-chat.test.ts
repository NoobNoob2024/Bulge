import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadConfigMock as loadConfig,
  resolveGatewayPortMock as resolveGatewayPort,
} from "../gateway/gateway-connection.test-mocks.js";
import { captureEnv, withEnvAsync } from "../test-utils/env.js";

const resolveGatewayAuthSecretStatusMock = vi.fn();

vi.mock("../gateway/gateway-auth-secret-status.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../gateway/gateway-auth-secret-status.js")>();
  return {
    ...actual,
    resolveGatewayAuthSecretStatus: (
      ...args: Parameters<typeof actual.resolveGatewayAuthSecretStatus>
    ) => {
      if (resolveGatewayAuthSecretStatusMock.getMockImplementation()) {
        return resolveGatewayAuthSecretStatusMock(...args);
      }
      return actual.resolveGatewayAuthSecretStatus(...args);
    },
  };
});

const { resolveGatewayConnection } = await import("./gateway-chat.js");

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

type ModeExecProviderFixture = {
  tokenMarker: string;
  passwordMarker: string;
  providers: {
    tokenProvider: {
      source: "exec";
      command: string;
      args: string[];
      allowInsecurePath: true;
    };
    passwordProvider: {
      source: "exec";
      command: string;
      args: string[];
      allowInsecurePath: true;
    };
  };
};

async function withModeExecProviderFixture(
  label: string,
  run: (fixture: ModeExecProviderFixture) => Promise<void>,
) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `bulge-tui-mode-${label}-`));
  const tokenMarker = path.join(tempDir, "token-provider-ran");
  const passwordMarker = path.join(tempDir, "password-provider-ran");
  const tokenExecProgram = [
    "const fs=require('node:fs');",
    `fs.writeFileSync(${JSON.stringify(tokenMarker)},'1');`,
    "process.stdout.write(JSON.stringify({ protocolVersion: 1, values: { TOKEN_SECRET: 'token-from-exec' } }));", // pragma: allowlist secret
  ].join("");
  const passwordExecProgram = [
    "const fs=require('node:fs');",
    `fs.writeFileSync(${JSON.stringify(passwordMarker)},'1');`,
    "process.stdout.write(JSON.stringify({ protocolVersion: 1, values: { PASSWORD_SECRET: 'password-from-exec' } }));", // pragma: allowlist secret
  ].join("");

  try {
    await run({
      tokenMarker,
      passwordMarker,
      providers: {
        tokenProvider: {
          source: "exec",
          command: process.execPath,
          args: ["-e", tokenExecProgram],
          allowInsecurePath: true,
        },
        passwordProvider: {
          source: "exec",
          command: process.execPath,
          args: ["-e", passwordExecProgram],
          allowInsecurePath: true,
        },
      },
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

describe("resolveGatewayConnection", () => {
  let envSnapshot: ReturnType<typeof captureEnv>;

  beforeEach(() => {
    envSnapshot = captureEnv([
      "BULGE_GATEWAY_URL",
      "BULGE_GATEWAY_TOKEN",
      "BULGE_GATEWAY_PASSWORD",
      "CLAWDBOT_GATEWAY_URL",
    ]);
    loadConfig.mockClear();
    resolveGatewayPort.mockClear();
    resolveGatewayAuthSecretStatusMock.mockReset();
    resolveGatewayPort.mockReturnValue(18789);
    delete process.env.BULGE_GATEWAY_URL;
    delete process.env.BULGE_GATEWAY_TOKEN;
    delete process.env.BULGE_GATEWAY_PASSWORD;
    delete process.env.CLAWDBOT_GATEWAY_URL;
  });

  afterEach(() => {
    envSnapshot.restore();
  });

  it("throws when url override is missing explicit credentials", async () => {
    loadConfig.mockReturnValue({ gateway: { mode: "local" } });

    await expect(resolveGatewayConnection({ url: "wss://override.example/ws" })).rejects.toThrow(
      "explicit credentials",
    );
  });

  it.each([
    {
      label: "token",
      auth: { token: "explicit-token" },
      expected: { token: "explicit-token", password: undefined },
    },
    {
      label: "password",
      auth: { password: "explicit-password" },
      expected: { token: undefined, password: "explicit-password" },
    },
  ])("uses explicit $label when url override is set", async ({ auth, expected }) => {
    loadConfig.mockReturnValue({ gateway: { mode: "local" } });

    const result = await resolveGatewayConnection({
      url: "wss://override.example/ws",
      ...auth,
    });

    expect(result).toEqual({
      url: "wss://override.example/ws",
      ...expected,
    });
  });
  it("uses config auth token for local mode when both config and env tokens are set", async () => {
    loadConfig.mockReturnValue({ gateway: { mode: "local", auth: { token: "config-token" } } });

    await withEnvAsync({ BULGE_GATEWAY_TOKEN: "env-token" }, async () => {
      const result = await resolveGatewayConnection({});
      expect(result.token).toBe("config-token");
    });
  });

  it("falls back to BULGE_GATEWAY_TOKEN when config token is missing", async () => {
    loadConfig.mockReturnValue({ gateway: { mode: "local" } });

    await withEnvAsync({ BULGE_GATEWAY_TOKEN: "env-token" }, async () => {
      const result = await resolveGatewayConnection({});
      expect(result.token).toBe("env-token");
    });
  });

  it("uses local password auth when gateway.auth.mode is unset and password-only is configured", async () => {
    loadConfig.mockReturnValue({
      gateway: {
        mode: "local",
        auth: {
          password: "config-password", // pragma: allowlist secret
        },
      },
    });

    const result = await resolveGatewayConnection({});
    expect(result.password).toBe("config-password");
    expect(result.token).toBeUndefined();
  });

  it("fails when both local token and password are configured but gateway.auth.mode is unset", async () => {
    loadConfig.mockReturnValue({
      gateway: {
        mode: "local",
        auth: {
          token: "config-token",
          password: "config-password", // pragma: allowlist secret
        },
      },
    });

    await expect(resolveGatewayConnection({})).rejects.toThrow(
      "gateway.auth.mode is unset. Set gateway.auth.mode to token or password.",
    );
  });

  it("resolves env-template config auth token from referenced env var", async () => {
    loadConfig.mockReturnValue({
      secrets: {
        providers: {
          default: { source: "env" },
        },
      },
      gateway: {
        mode: "local",
        auth: { token: "${CUSTOM_GATEWAY_TOKEN}" },
      },
    });

    await withEnvAsync({ CUSTOM_GATEWAY_TOKEN: "custom-token" }, async () => {
      const result = await resolveGatewayConnection({});
      expect(result.token).toBe("custom-token");
    });
  });

  it("fails with guidance when env-template config auth token is unresolved", async () => {
    loadConfig.mockReturnValue({
      gateway: {
        mode: "local",
        auth: { token: "${MISSING_GATEWAY_TOKEN}" },
      },
    });

    await expect(resolveGatewayConnection({})).rejects.toThrow(
      "gateway.auth.token SecretRef is unresolved",
    );
  });

  it("prefers BULGE_GATEWAY_PASSWORD over remote password fallback", async () => {
    loadConfig.mockReturnValue({
      gateway: {
        mode: "remote",
        remote: { url: "wss://remote.example/ws", token: "remote-token", password: "remote-pass" }, // pragma: allowlist secret
      },
    });

    const gatewayPasswordEnv = "BULGE_GATEWAY_PASSWORD"; // pragma: allowlist secret
    const gatewayPassword = "env-pass"; // pragma: allowlist secret
    await withEnvAsync({ [gatewayPasswordEnv]: gatewayPassword }, async () => {
      const result = await resolveGatewayConnection({});
      expect(result.password).toBe(gatewayPassword);
    });
  });

  it.runIf(process.platform !== "win32")(
    "resolves file-backed SecretRef token for local mode",
    async () => {
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-tui-file-secret-"));
      const secretFile = path.join(tempDir, "secrets.json");
      await fs.writeFile(secretFile, JSON.stringify({ gatewayToken: "file-secret-token" }), "utf8");
      await fs.chmod(secretFile, 0o600);

      loadConfig.mockReturnValue({
        secrets: {
          providers: {
            fileProvider: {
              source: "file",
              path: secretFile,
              mode: "json",
              allowInsecurePath: true,
            },
          },
        },
        gateway: {
          mode: "local",
          auth: {
            token: { source: "file", provider: "fileProvider", id: "/gatewayToken" },
          },
        },
      });

      try {
        const result = await resolveGatewayConnection({});
        expect(result.token).toBe("file-secret-token");
      } finally {
        await fs.rm(tempDir, { recursive: true, force: true });
      }
    },
  );

  it("resolves exec-backed SecretRef token for local mode", async () => {
    loadConfig.mockReturnValue({
      gateway: {
        mode: "local",
        auth: {
          token: { source: "exec", provider: "execProvider", id: "EXEC_GATEWAY_TOKEN" },
        },
      },
    });
    resolveGatewayAuthSecretStatusMock.mockResolvedValueOnce({
      value: "exec-secret-token",
      source: "secretRef",
      secretRefConfigured: true,
    });

    const result = await resolveGatewayConnection({});
    expect(result.token).toBe("exec-secret-token");
    expect(resolveGatewayAuthSecretStatusMock).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "gateway.auth.token",
      }),
    );
  });

  it("resolves only token SecretRef when gateway.auth.mode is token", async () => {
    await withModeExecProviderFixture("token", async ({ tokenMarker, passwordMarker }) => {
      loadConfig.mockReturnValue({
        gateway: {
          mode: "local",
          auth: {
            mode: "token",
            token: { source: "exec", provider: "tokenProvider", id: "TOKEN_SECRET" },
            password: { source: "exec", provider: "passwordProvider", id: "PASSWORD_SECRET" },
          },
        },
      });
      resolveGatewayAuthSecretStatusMock.mockImplementation(async ({ path }) => {
        if (path === "gateway.auth.token") {
          await fs.writeFile(tokenMarker, "1", "utf8");
          return {
            value: "token-from-exec",
            source: "secretRef",
            secretRefConfigured: true,
          };
        }
        await fs.writeFile(passwordMarker, "1", "utf8");
        return {
          value: "password-from-exec",
          source: "secretRef",
          secretRefConfigured: true,
        };
      });

      const result = await resolveGatewayConnection({});
      expect(result.token).toBe("token-from-exec");
      expect(result.password).toBeUndefined();
      expect(await fileExists(tokenMarker)).toBe(true);
      expect(await fileExists(passwordMarker)).toBe(false);
      expect(resolveGatewayAuthSecretStatusMock).toHaveBeenCalledTimes(1);
      expect(resolveGatewayAuthSecretStatusMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: "gateway.auth.token",
        }),
      );
    });
  });

  it("resolves only password SecretRef when gateway.auth.mode is password", async () => {
    await withModeExecProviderFixture("password", async ({ tokenMarker, passwordMarker }) => {
      loadConfig.mockReturnValue({
        gateway: {
          mode: "local",
          auth: {
            mode: "password",
            token: { source: "exec", provider: "tokenProvider", id: "TOKEN_SECRET" },
            password: { source: "exec", provider: "passwordProvider", id: "PASSWORD_SECRET" },
          },
        },
      });
      resolveGatewayAuthSecretStatusMock.mockImplementation(async ({ path }) => {
        if (path === "gateway.auth.token") {
          await fs.writeFile(tokenMarker, "1", "utf8");
          return {
            value: "token-from-exec",
            source: "secretRef",
            secretRefConfigured: true,
          };
        }
        await fs.writeFile(passwordMarker, "1", "utf8");
        return {
          value: "password-from-exec",
          source: "secretRef",
          secretRefConfigured: true,
        };
      });

      const result = await resolveGatewayConnection({});
      expect(result.password).toBe("password-from-exec");
      expect(result.token).toBeUndefined();
      expect(await fileExists(tokenMarker)).toBe(false);
      expect(await fileExists(passwordMarker)).toBe(true);
      expect(resolveGatewayAuthSecretStatusMock).toHaveBeenCalledTimes(1);
      expect(resolveGatewayAuthSecretStatusMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: "gateway.auth.password",
        }),
      );
    });
  });
});
