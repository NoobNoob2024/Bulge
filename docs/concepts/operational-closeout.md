---
summary: "Final release, artifact, and operational closeout gates after the migration."
read_when:
  - Auditing whether the migration is operationally sealed
  - Verifying release artifacts, stable suites, and repo-wide closeout checks
title: "Operational Closeout"
---

# Operational closeout

Last updated: 2026-03-23

The migration is not operationally complete just because the source tree is cleaner.

Bulge now carries a final operational closeout manifest:

- `src/operational-closeout.json`

This manifest records the minimum release artifacts, suite metadata, and closeout
inputs that must still exist after the migration.

## What this closes out

- final build artifacts that prove the core release shape still exists
- curated stable suites for migration regression and bind-required gateway cases
- repo-wide closeout inputs such as source layout, shell boundaries, security trust, and final closeout
- the final docs that explain how to run and audit the migrated tree

## Enforcement

The operational closeout audit is checked by:

- `pnpm check:operational-closeout`

The stable operational regression sweep is:

- `pnpm test:suite:operational-closeout`

## Relationship to the other migration guards

- [Testing](/help/testing) defines the stable suite map
- [Final closeout](/concepts/final-closeout) seals retired files and entry families
- [Security and trust](/concepts/security-trust) seals authz and trust truth
- [Runtime boundaries](/concepts/runtime-boundaries) seals runtime and fail-closed anchors

Operational closeout is the final repository-level gate that ties those earlier
migration seals to actual artifacts and stable regression suites.
