---
summary: "Repository-wide closeout rules after the Tanther migration."
read_when:
  - Auditing whether the migration-era shell debt is actually gone
  - Reviewing changes that might reintroduce retired gateway/cli/plugin shells
title: "Final Closeout"
---

# Final closeout

Last updated: 2026-03-23

The migration is not considered complete just because the code builds.

Bulge now carries a repository-wide closeout manifest:

- `src/final-closeout.json`

That manifest records the migration-era files and CLI entry families that are
not allowed to come back after the A–I cleanup is complete.

## What this closes out

- retired gateway surface utilities that used to hold transport truth
- retired `nodes.ts` and related node mega-handlers
- retired plugin legacy owners that have moved into `function`, `expansion`, or `gnu-auto`
- retired top-level CLI entry files that have moved into `gnu-interact`

## Enforcement

The closeout audit is checked by:

- `pnpm check:final-closeout`

This check ensures:

- retired files have not reappeared
- retired top-level CLI entrypoints have not reappeared
- the required migration docs still exist
- the source layout, shell boundary, and final migration suite artifacts remain present

## Relationship to the other migration guards

- [Source layout](/concepts/source-layout) defines the canonical layer map
- [Bulge shell](/concepts/bulge-shell) defines what the shell may still own
- [Testing](/help/testing) defines the final migration suite
- [Operational closeout](/concepts/operational-closeout) defines the final release and artifact gate

The final closeout check is the repo-level seal that those earlier migrations
must continue to hold instead of drifting back into historical shell sprawl.
