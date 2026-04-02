import { describe, expect, it } from "vitest";
import { formatBackupCreateSummary, type BackupCreateResult } from "./backup-create.js";

function makeResult(overrides: Partial<BackupCreateResult> = {}): BackupCreateResult {
  return {
    createdAt: "2026-01-01T00:00:00.000Z",
    archiveRoot: "bulge-backup-2026-01-01",
    archivePath: "/tmp/bulge-backup.tar.gz",
    dryRun: false,
    includeWorkspace: true,
    onlyConfig: false,
    verified: false,
    assets: [],
    skipped: [],
    ...overrides,
  };
}

describe("formatBackupCreateSummary", () => {
  it("formats created archives with included and skipped paths", () => {
    const lines = formatBackupCreateSummary(
      makeResult({
        verified: true,
        assets: [
          {
            kind: "state",
            sourcePath: "/state",
            archivePath: "archive/state",
            displayPath: "~/.bulge",
          },
        ],
        skipped: [
          {
            kind: "workspace",
            sourcePath: "/workspace",
            displayPath: "~/Projects/bulge",
            reason: "covered",
            coveredBy: "~/.bulge",
          },
        ],
      }),
    );

    expect(lines).toEqual([
      "Backup archive: /tmp/bulge-backup.tar.gz",
      "Included 1 path:",
      "- state: ~/.bulge",
      "Skipped 1 path:",
      "- workspace: ~/Projects/bulge (covered by ~/.bulge)",
      "Created /tmp/bulge-backup.tar.gz",
      "Archive verification: passed",
    ]);
  });

  it("formats dry runs and pluralized counts", () => {
    const lines = formatBackupCreateSummary(
      makeResult({
        dryRun: true,
        assets: [
          {
            kind: "config",
            sourcePath: "/config",
            archivePath: "archive/config",
            displayPath: "~/.bulge/config.json",
          },
          {
            kind: "credentials",
            sourcePath: "/oauth",
            archivePath: "archive/oauth",
            displayPath: "~/.bulge/oauth",
          },
        ],
      }),
    );

    expect(lines).toEqual([
      "Backup archive: /tmp/bulge-backup.tar.gz",
      "Included 2 paths:",
      "- config: ~/.bulge/config.json",
      "- credentials: ~/.bulge/oauth",
      "Dry run only; archive was not written.",
    ]);
  });
});
