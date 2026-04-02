export type OptionalPackInstallChoice = "npm" | "local";

export type OptionalPackManifest = {
  npmSpec: string;
  localPath: string;
  defaultChoice: OptionalPackInstallChoice;
};

export type OptionalPackRuntimeMode = "bundled" | "optional";

export type OptionalPackInstallState = {
  kind: "optional-pack";
  mode: OptionalPackInstallChoice;
  npmSpec?: string;
  localPath?: string;
  defaultChoice?: OptionalPackInstallChoice;
};

export function normalizeOptionalPackManifest(value: unknown): OptionalPackManifest | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const install = value as {
    npmSpec?: unknown;
    localPath?: unknown;
    defaultChoice?: unknown;
  };
  const npmSpec = typeof install.npmSpec === "string" ? install.npmSpec.trim() : "";
  const localPath = typeof install.localPath === "string" ? install.localPath.trim() : "";
  const defaultChoice =
    install.defaultChoice === "npm" || install.defaultChoice === "local"
      ? install.defaultChoice
      : localPath
        ? "local"
        : "npm";
  if (!npmSpec || !localPath) {
    return null;
  }
  return {
    npmSpec,
    localPath,
    defaultChoice,
  };
}

export function resolveOptionalPackRuntimeMode(value: unknown): OptionalPackRuntimeMode {
  return normalizeOptionalPackManifest(value) ? "optional" : "bundled";
}
