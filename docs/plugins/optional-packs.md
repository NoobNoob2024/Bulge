---
summary: "Design contract for optional packs, installable resource packs, and runtime overlay boundaries"
read_when:
  - You are designing installable packs or optional runtime delivery
  - You need the canonical strategy for bundled vs installable resources
  - You are changing build, release, connector install, or plugin lifecycle behavior
title: "Optional Packs"
---

# Optional packs

Bulge now treats optional packs as a first-class packaging strategy, not an implementation detail.

This document is the canonical design contract for:

- bundled core runtime
- installable resource packs
- optional runtime overlay
- connector-facing install choices
- lifecycle and trust semantics

## Goals

- Keep the core build smaller and easier to audit.
- Keep optional resources out of the default release artifact unless a flow explicitly asks for them.
- Make installability, trust, enablement, and authorization explicit instead of inferred.
- Let connector-facing surfaces present a clean install story without pretending optional resources are bundled core.

## Core terms

### Bundled core

A resource that ships as part of the core build and is expected to exist after `pnpm build`.

Canonical artifact boundary:

- `artifactBoundary = bundled-core`

### Optional pack

A resource that is _known_ to Bulge but is not part of the default core build artifact.

Canonical install contract comes from `bulge.install` metadata and is normalized by:

- `src/plugins/optional-pack.ts`

Canonical lifecycle markers:

- `installKind = optional-pack`
- `optionalPack = true`

### Runtime overlay

`dist-runtime/` is the runtime overlay root for optional runtime artifacts.

It is not part of the base build.

- `pnpm build` produces core build only
- `pnpm build:runtime-overlay` produces optional runtime overlay
- `pnpm build:docker` produces both

Canonical artifact manifests:

- `dist/build-layout.json`
- `dist-runtime/build-layout.json`

## Install contract

An installable optional pack must declare:

- `bulge.install.npmSpec`
- `bulge.install.localPath`
- `bulge.install.defaultChoice`

Current supported operator choices:

- `npm`
- `local`

These normalize to:

- `OptionalPackManifest`
- `OptionalPackInstallState`

from `src/plugins/optional-pack.ts`.

Install records must carry:

- `installKind`
- `optionalPackMode`
- `optionalPackNpmSpec`
- `optionalPackLocalPath`
- `optionalPackDefaultChoice`

Those fields live in the install config contract so optional-pack installs can be audited without guessing.

## Lifecycle contract

Optional packs do not become trusted or active merely because they exist.

The canonical lifecycle split is:

- install state
- activation state
- trust state
- authorization state
- runtime state
- ownership state
- artifact boundary

Important implications:

- `installed` does not imply `enabled`
- `enabled` does not imply `trusted`
- `trusted` does not imply `authorized`
- `authorized` does not imply `loaded`

This is intentional. Optional packs are not “present therefore valid”.

## Trust model

Optional packs must not widen the default trust boundary.

Rules:

- installable presence is not trust
- enabled state is not trust
- optional-pack runtime is not bundled-core
- connector catalog must show lifecycle truth explicitly
- release/build scripts must not silently fold installable packs back into bundled runtime

## Build and release rules

### Base build

`pnpm build` must produce:

- `dist/`
- `dist/build-layout.json`

It must not produce:

- `dist-runtime/`

### Runtime overlay build

`pnpm build:runtime-overlay` may produce:

- `dist-runtime/`
- `dist-runtime/build-layout.json`

### Release policy

The npm release artifact is the core build.

It must not ship `dist-runtime/` by default.

Release checks must treat optional-pack drift as a contract failure, not as a warning.

## Connector-facing behavior

The `connector` surface may present:

- catalog entries
- resource identifiers
- runtime identifiers
- lifecycle status
- install choices
- enable/disable state
- trust/authorization/runtime state

It must not pretend:

- that optional packs are bundled core
- that a `resourceId` and a `runtimeId` are always the same thing
- that installation implies activation
- that activation implies trust
- that trust implies authorization

The `connect` surface is separate. Live attachment belongs there, not in optional-pack install UX.

## Negative rules

Do not:

- reintroduce installable packs into `dist/extensions` as if they were bundled core
- use root dependencies as a hidden mirror for installable runtime ownership
- let loader fallback silently convert missing optional runtime into bundled behavior
- make connector UX guess lifecycle state from wording or heuristics

## Current implementation anchors

Code anchors for this strategy:

- `src/plugins/optional-pack.ts`
- `src/plugins/lifecycle.ts`
- `src/config/types.installs.ts`
- `scripts/runtime-postbuild.mjs`
- `scripts/lib/repo-layout.mjs`
- `scripts/release-check.ts`

Docs that should stay aligned:

- [Plugin manifest](/plugins/manifest)
- [Plugin bundles](/plugins/bundles)
- [plugins CLI](/cli/plugins)
- [Gateway architecture](/concepts/architecture)
- [Resource taxonomy](/plugins/resource-taxonomy)
