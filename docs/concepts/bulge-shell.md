---
summary: "What the Bulge shell still owns after the Tanther migration, and what it must not own."
read_when:
  - Auditing Bulge vs Tanther ownership
  - Deciding whether a new module belongs in shell, function, expansion, or automation
title: "Bulge Shell"
---

# Bulge shell

Last updated: 2026-04-02

Bulge is no longer allowed to quietly act as the kernel.

After the migration, Bulge is the **shell**:

- transport
- operator-facing surfaces
- workflow presentation
- user-facing entrypoints

It is **not** the canonical owner of authority, install truth, or extension truth.

## Shell-owned roots

The shell manifest is tracked in:

- `src/gnu-interact/shell-boundaries.json`

The shell currently spans these historical host roots:

- `src/gnu-interact`
- `src/gateway`
- `src/browser`
- `src/cli`
- `src/commands`
- `src/tui`
- `src/interactive`
- `src/docs`
- `src/canvas-host`
- `src/media`

This does **not** mean those directories are the canonical home forever. It means
they are the current shell-owned surface area until a later physical collapse is
worth the churn.

## What the shell is allowed to own

- gateway transport and protocol adapters
- browser/http control surfaces
- CLI and interactive entrypoints
- surface rendering and workflow presentation

## What the shell must not own

- execution authority truth
- resource/install truth
- provider/channel/plugin canonical metadata truth
- automation legitimacy or bounded-action policy

## Canonical bridges out of the shell

When the shell needs authority or runtime legitimacy, it must cross explicit
bridges rather than manufacture local truth.

Authority bridge files:

- `src/gateway/system-run-approval-authority.ts`
- `src/gateway/tanther-exec-authority.ts`
- `src/core/tanther/tanther-exec-authority.ts`
- `src/core/tanther/tanther-exec-policy.ts`
- `src/core/tanther/tanther-bulge-contracts.ts`

Canonical contract roots:

- function: `src/function/surfaces`, `src/function/resources`, `src/function/providers`
- expansion: `src/expansion/resources`, `src/expansion/providers`
- automation: `src/gnu-auto/plugins`, `src/gnu-auto/providers`, `src/gnu-auto/nodes`

## Relationship to Tanther

Tanther owns:

- authority
- bounded automation contracts
- bounded interaction contracts
- kernel-facing invariants

Bulge owns:

- transport shells
- browser/UI shells
- CLI/operator shells
- human-facing workflow surfaces

The canonical pairing of those responsibilities is:

- [Tanther boundaries](/concepts/tanther-boundaries)
- [Source layout](/concepts/source-layout)
- [Surface boundaries](/web/surface-boundaries)

## Enforcement

The shell boundary manifest is checked by:

- `pnpm check:shell-boundaries`

This ensures shell roots, bridge files, and source-layout ownership stay aligned
instead of drifting silently.
