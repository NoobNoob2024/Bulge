import { describe, expect, it } from "vitest";
import { buildPlatformRuntimeLogHints, buildPlatformServiceStartHints } from "./runtime-hints.js";

describe("buildPlatformRuntimeLogHints", () => {
  it("renders launchd log hints on darwin", () => {
    expect(
      buildPlatformRuntimeLogHints({
        platform: "darwin",
        env: {
          BULGE_STATE_DIR: "/tmp/bulge-state",
          BULGE_LOG_PREFIX: "gateway",
        },
        systemdServiceName: "bulge-gateway",
        windowsTaskName: "OpenClaw Gateway",
      }),
    ).toEqual([
      "Launchd stdout (if installed): /tmp/bulge-state/logs/gateway.log",
      "Launchd stderr (if installed): /tmp/bulge-state/logs/gateway.err.log",
    ]);
  });

  it("renders systemd and windows hints by platform", () => {
    expect(
      buildPlatformRuntimeLogHints({
        platform: "linux",
        systemdServiceName: "bulge-gateway",
        windowsTaskName: "OpenClaw Gateway",
      }),
    ).toEqual(["Logs: journalctl --user -u bulge-gateway.service -n 200 --no-pager"]);
    expect(
      buildPlatformRuntimeLogHints({
        platform: "win32",
        systemdServiceName: "bulge-gateway",
        windowsTaskName: "OpenClaw Gateway",
      }),
    ).toEqual(['Logs: schtasks /Query /TN "OpenClaw Gateway" /V /FO LIST']);
  });
});

describe("buildPlatformServiceStartHints", () => {
  it("builds platform-specific service start hints", () => {
    expect(
      buildPlatformServiceStartHints({
        platform: "darwin",
        installCommand: "bulge gateway install",
        startCommand: "bulge gateway",
        launchAgentPlistPath: "~/Library/LaunchAgents/com.bulge.gateway.plist",
        systemdServiceName: "bulge-gateway",
        windowsTaskName: "OpenClaw Gateway",
      }),
    ).toEqual([
      "bulge gateway install",
      "bulge gateway",
      "launchctl bootstrap gui/$UID ~/Library/LaunchAgents/com.bulge.gateway.plist",
    ]);
    expect(
      buildPlatformServiceStartHints({
        platform: "linux",
        installCommand: "bulge gateway install",
        startCommand: "bulge gateway",
        launchAgentPlistPath: "~/Library/LaunchAgents/com.bulge.gateway.plist",
        systemdServiceName: "bulge-gateway",
        windowsTaskName: "OpenClaw Gateway",
      }),
    ).toEqual([
      "bulge gateway install",
      "bulge gateway",
      "systemctl --user start bulge-gateway.service",
    ]);
  });
});
