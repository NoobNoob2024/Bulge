import type { OptionalPackInstallChoice } from "../expansion/resources/optional-pack.js";

export type InstallRecordBase = {
  source: "npm" | "archive" | "path";
  spec?: string;
  sourcePath?: string;
  installPath?: string;
  version?: string;
  resolvedName?: string;
  resolvedVersion?: string;
  resolvedSpec?: string;
  integrity?: string;
  shasum?: string;
  resolvedAt?: string;
  installedAt?: string;
  installKind?: "standard" | "optional-pack";
  optionalPackMode?: OptionalPackInstallChoice;
  optionalPackNpmSpec?: string;
  optionalPackLocalPath?: string;
  optionalPackDefaultChoice?: OptionalPackInstallChoice;
};
