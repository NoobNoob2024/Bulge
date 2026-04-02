import {
  normalizeOptionalPackManifest,
  resolveOptionalPackRuntimeMode,
  type OptionalPackInstallChoice,
  type OptionalPackManifest,
  type OptionalPackRuntimeMode,
} from "../../src/expansion/resources/optional-pack.js";

export type ExtensionPackageJson = {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  bulge?: {
    install?: {
      npmSpec?: string;
      localPath?: string;
      defaultChoice?: string;
    };
    releaseChecks?: {
      rootDependencyMirrorAllowlist?: string[];
    };
  };
};

export type BundledExtension = { id: string; packageJson: ExtensionPackageJson };
export type BundledExtensionMetadata = BundledExtension & {
  npmSpec?: string;
  localPath?: string;
  defaultChoice?: OptionalPackInstallChoice;
  bundledByDefault: boolean;
  runtimeMode: OptionalPackRuntimeMode;
  optionalPack?: OptionalPackManifest;
  rootDependencyMirrorAllowlist: string[];
};

export function isInstallableExtensionPackage(packageJson: ExtensionPackageJson): boolean {
  return normalizeOptionalPackManifest(packageJson.bulge?.install) !== null;
}

export function normalizeBundledExtensionMetadata(
  extensions: BundledExtension[],
): BundledExtensionMetadata[] {
  return extensions.map((extension) => {
    const optionalPack = normalizeOptionalPackManifest(extension.packageJson.bulge?.install);
    const runtimeMode = resolveOptionalPackRuntimeMode(extension.packageJson.bulge?.install);
    return {
      ...extension,
      runtimeMode,
      optionalPack: optionalPack ?? undefined,
      bundledByDefault: runtimeMode === "bundled",
      npmSpec:
        optionalPack?.npmSpec ??
        (runtimeMode === "bundled" && typeof extension.packageJson.name === "string"
          ? extension.packageJson.name.trim()
          : undefined),
      localPath: optionalPack?.localPath,
      defaultChoice: optionalPack?.defaultChoice,
      rootDependencyMirrorAllowlist:
        extension.packageJson.bulge?.releaseChecks?.rootDependencyMirrorAllowlist?.filter(
          (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
        ) ?? [],
    };
  });
}

export function collectBundledExtensionManifestErrors(extensions: BundledExtension[]): string[] {
  const errors: string[] = [];

  for (const extension of extensions) {
    const install = extension.packageJson.bulge?.install;
    const bulgeDependency = extension.packageJson.dependencies?.bulge?.trim();
    const bulgePeer = extension.packageJson.peerDependencies?.bulge?.trim();
    const bulgePeerOptional =
      extension.packageJson.peerDependenciesMeta?.bulge?.optional === true;
    if (install) {
      if (!install.npmSpec || typeof install.npmSpec !== "string" || !install.npmSpec.trim()) {
        errors.push(
          `bundled extension '${extension.id}' manifest invalid | bulge.install.npmSpec must be a non-empty string`,
        );
      }
      if (
        !install.localPath ||
        typeof install.localPath !== "string" ||
        !install.localPath.trim()
      ) {
        errors.push(
          `bundled extension '${extension.id}' manifest invalid | bulge.install.localPath must be a non-empty string`,
        );
      }
      if (install.defaultChoice !== "npm" && install.defaultChoice !== "local") {
        errors.push(
          `bundled extension '${extension.id}' manifest invalid | bulge.install.defaultChoice must be "npm" or "local"`,
        );
      }
    }

    const allowlist = extension.packageJson.bulge?.releaseChecks?.rootDependencyMirrorAllowlist;
    if (install && allowlist !== undefined) {
      errors.push(
        `bundled extension '${extension.id}' manifest invalid | installable extensions must not declare bulge.releaseChecks.rootDependencyMirrorAllowlist`,
      );
    }
    if (allowlist === undefined) {
      if (install) {
        if (bulgeDependency) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | installable extensions must not declare dependencies.bulge`,
          );
        }
        if (!bulgePeer) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | installable extensions must declare peerDependencies.bulge`,
          );
        }
        if (!bulgePeerOptional) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | installable extensions must mark peerDependenciesMeta.bulge.optional=true`,
          );
        }
      } else {
        if (bulgeDependency) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | bundled extensions must not declare dependencies.bulge`,
          );
        }
        if (bulgePeer) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | bundled extensions must not declare peerDependencies.bulge`,
          );
        }
        if (bulgePeerOptional) {
          errors.push(
            `bundled extension '${extension.id}' manifest invalid | bundled extensions must not declare peerDependenciesMeta.bulge.optional`,
          );
        }
      }
      continue;
    }
    if (!Array.isArray(allowlist)) {
      errors.push(
        `bundled extension '${extension.id}' manifest invalid | bulge.releaseChecks.rootDependencyMirrorAllowlist must be an array of non-empty strings`,
      );
      continue;
    }
    const invalidEntries = allowlist.filter((entry) => typeof entry !== "string" || !entry.trim());
    if (invalidEntries.length > 0) {
      errors.push(
        `bundled extension '${extension.id}' manifest invalid | bulge.releaseChecks.rootDependencyMirrorAllowlist must contain only non-empty strings`,
      );
    }
  }

  return errors;
}
