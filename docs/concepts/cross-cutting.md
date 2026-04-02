---
summary: "Cross-cutting support ownership after the Tanther migration."
read_when:
  - Auditing shared helpers, routing truth, and ambient type shims
  - Deciding whether a helper belongs in core or a higher layer
title: "Cross-Cutting Core"
---

# Cross-cutting core

Last updated: 2026-03-23

Cross-cutting support is no longer allowed to float as anonymous top-level
helpers.

The canonical cross-cutting roots are now physically inside `src/core`:

- `src/core/shared`
- `src/core/routing`
- `src/core/types`

## What belongs here

- shared value helpers and schemas
- routing identities, account lookup, and session-key truth
- ambient type shims and declarations

## What does not belong here

- gateway-specific payload shaping
- CLI-only formatting logic
- plugin runtime ownership
- automation orchestration

If a helper depends on product-surface semantics, it should be pushed upward
into `function`, `gnu-auto`, or `gnu-interact` instead of hiding inside a
generic cross-cutting directory.

## Enforcement

The cross-cutting manifest is tracked in:

- `src/core/cross-cutting.json`

It is checked by:

- `pnpm check:cross-cutting`

This ensures the retired top-level roots do not come back and that the
canonical source-layout mapping stays aligned with the physical tree.
