---
title: "Release Policy"
summary: "Public release channels, version naming, and cadence"
read_when:
  - Looking for public release channel definitions
  - Looking for version naming and cadence
---

# Release Policy

Bulge has three public release lanes:

- stable: tagged releases that publish to npm `latest`
- beta: prerelease tags that publish to npm `beta`
- dev: the moving head of `main`

## Version naming

- Stable release version: `YYYY.M.D`
  - Git tag: `vYYYY.M.D`
- Beta prerelease version: `YYYY.M.D-beta.N`
  - Git tag: `vYYYY.M.D-beta.N`
- Do not zero-pad month or day
- `latest` means the current stable npm release
- `beta` means the current prerelease npm release
- Beta releases may ship before the macOS app catches up

## Release cadence

- Releases move beta-first
- Stable follows only after the latest beta is validated
- Detailed release procedure, approvals, credentials, and recovery notes are
  maintainer-only

## Public references

- [`.github/workflows/bulge-npm-release.yml`](https://github.com/bulge/bulge/blob/main/.github/workflows/bulge-npm-release.yml)
- [`scripts/bulge-npm-release-check.ts`](https://github.com/bulge/bulge/blob/main/scripts/bulge-npm-release-check.ts)

## Build artifact policy

- `pnpm build` produces the publishable core artifact set.
- The npm package must include `dist/` and must not include `dist-runtime/`.
- `dist-runtime/` is an optional runtime overlay produced only by `pnpm build:runtime-overlay` or flows such as `pnpm build:docker`.
- Release validation requires `dist/build-layout.json` so artifact boundaries stay explicit.
- Runtime overlay layout, when built, is recorded in `dist-runtime/build-layout.json`.

Maintainers use the private release docs in
[`bulge/maintainers/release/README.md`](https://github.com/bulge/maintainers/blob/main/release/README.md)
for the actual runbook.
