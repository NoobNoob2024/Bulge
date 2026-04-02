---
summary: "Canonical five-layer source layout and the remaining legacy host roots."
read_when:
  - Auditing the repository structure after the Tanther migration
  - Looking for the authoritative home of a top-level `src/` directory
title: "Source Layout"
---

# Source layout

Last updated: 2026-03-23

Bulge now treats the source tree as a five-layer constitution, even where a
full physical move would still be disproportionately disruptive.

The canonical top-level roots are:

- `src/core`
- `src/function`
- `src/expansion`
- `src/gnu-auto`
- `src/gnu-interact`

The authoritative machine-readable map is:

- `src/source-layout.json`

The layout is enforced by:

- `node scripts/check-source-layout.mjs`

## Canonical roots

| Root | Owns |
| --- | --- |
| `src/core` | kernel-facing invariants, security, routing, sessions, shared state contracts |
| `src/function` | canonical shaped interfaces, resource contracts, surface projections |
| `src/expansion` | installable resources, channels, providers, manifests, plugin-facing contracts |
| `src/gnu-auto` | daemons, hooks, automation runtimes, maintenance workflows |
| `src/gnu-interact` | gateway transport, browser surfaces, CLI, interactive entrypoints |

## Legacy host roots

Some historical top-level directories still exist because the migration already
reassigned their ownership, but a final physical collapse would be mostly
mechanical churn. They are now explicitly treated as **legacy host roots**.

### `core`-owned host roots

The first three have already been physically collapsed into `src/core`:

- `shared` -> `src/core/shared`
- `routing` -> `src/core/routing`
- `types` -> `src/core/types`

- `config`
- `security`
- `secrets`
- `sessions`
- `compat`
- `infra`
- `logging`
- `i18n`
- `utils`
- `pairing`
- `test-helpers`
- `test-utils`

### `function`-owned host roots

- `acp`
- `agents`
- `context-engine`
- `link-understanding`
- `markdown`
- `media-understanding`
- `memory`

### `expansion`-owned host roots

- `channels`
- `providers`
- `plugins`
- `plugin-sdk`
- `plugin-sdk-internal`
- `line`
- `whatsapp`
- `tts`

### `gnu-auto`-owned host roots

- `auto-reply`
- `cron`
- `daemon`
- `hooks`
- `node-host`
- `process`
- `scripts`
- `terminal`

### `gnu-interact`-owned host roots

- `gateway`
- `browser`
- `cli`
- `commands`
- `interactive`
- `tui`
- `wizard`
- `docs`
- `canvas-host`
- `media`

## Why this exists

This layout does three jobs:

1. It makes the five-layer constitution visible in the tree instead of leaving
   it as a doc-only rule.
2. It stops top-level directory ownership from drifting silently.
3. It lets us physically collapse the low-risk cross-cutting roots first, and
   keep larger already-migrated host roots stable until a future
   physical collapse is worth the churn.

## Related docs

- [Tanther boundaries](/concepts/tanther-boundaries)
- [Gateway architecture](/concepts/architecture)
- [Cross-cutting core](/concepts/cross-cutting)
- [Optional packs](/plugins/optional-packs)
