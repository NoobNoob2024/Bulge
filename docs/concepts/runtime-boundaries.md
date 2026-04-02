---
summary: "Runtime, infra, and Tanther adapter boundaries after the migration."
read_when:
  - Auditing infra ownership and runtime truth
  - Deciding whether a runtime concern belongs in core, gnu-auto, or the shell
title: "Runtime Boundaries"
---

# Runtime boundaries

Last updated: 2026-03-23

Runtime support is not allowed to stay as a vague `infra` blob.

After the migration:

- Tanther authority contracts live in `src/core/tanther`
- Bulge runtime execution lives in `src/node-host`, `src/process`, and `src/daemon`
- fail-closed guardrails stay explicit in `src/infra` until a later physical collapse is worth the churn

## Core-owned authority contracts

The canonical Tanther bridge contracts now live at:

- `src/core/tanther/tanther-exec-authority.ts`
- `src/core/tanther/tanther-exec-policy.ts`
- `src/core/tanther/tanther-bulge-contracts.ts`

These are not shell helpers and are not generic infra utilities. They define
the authority seam between Bulge and Tanther.

## Runtime execution roots

The main runtime execution roots are:

- `src/node-host`
- `src/process`
- `src/daemon`

These belong to the automation/runtime side of the system, not to surface
payload shaping and not to the browser/CLI shell itself.

## Fail-closed anchors

The current fail-closed guardrail anchors include:

- `src/infra/net/fetch-guard.ts`
- `src/infra/net/ssrf.ts`
- `src/infra/fs-safe.ts`
- `src/infra/runtime-guard.ts`
- `src/infra/host-env-security.ts`
- `src/infra/exec-denied-surface.ts`

These are the places that must continue to reject unsafe runtime conditions
instead of silently falling back into permissive behavior.

## Enforcement

The runtime boundary manifest is tracked in:

- `src/core/runtime-boundaries.json`

It is checked by:

- `pnpm check:runtime-boundaries`

This ensures the Tanther contracts stay in `core`, the old `src/infra/tanther-*`
files do not reappear, and the fail-closed anchors remain visible.
