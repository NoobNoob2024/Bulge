---
summary: "Canonical security, trust, and capability boundaries after the migration."
read_when:
  - Auditing authz, trust state, and fail-closed behavior
  - Deciding whether a gateway capability rule belongs in core, function, or the shell
title: "Security And Trust"
---

# Security and trust

Last updated: 2026-03-23

Security and trust truth is not allowed to stay buried inside gateway shell code.

After the migration:

- gateway method authorization truth lives in `src/core/security`
- plugin trust state remains explicit in `src/plugins`
- gateway auth policy remains explicit in `src/gateway`
- capability shaping continues to fail closed when a method is unknown or a plugin is not trusted

## Core-owned authorization truth

The canonical gateway authorization contracts now live at:

- `src/core/security/method-scopes.ts`
- `src/core/security/role-policy.ts`

These define:

- operator scope requirements
- node-vs-operator method separation
- least-privilege scope resolution
- role authorization rules

The old gateway-local copies are retired:

- `src/gateway/method-scopes.ts`
- `src/gateway/role-policy.ts`

## Trust anchors

The current trust-state anchors include:

- `src/plugins/config-state.ts`
- `src/plugins/lifecycle.ts`
- `src/plugins/status.ts`
- `src/gateway/auth.ts`
- `src/gateway/auth-policy.ts`
- `src/gateway/server-runtime-config.ts`

These are the places that must continue to reject weak or ambiguous trust state instead of
implicitly treating installed or present resources as trusted.

## Capability anchors

The current capability-surface anchors include:

- `src/gateway/server-methods.ts`
- `src/gateway/server/plugins-http.ts`
- `src/agents/tools/gateway.ts`

These are the places where capability exposure must continue to respect role, scope, and
gateway method classification instead of silently expanding.

## Enforcement

The security and trust boundary manifest is tracked in:

- `src/core/security-trust.json`

It is checked by:

- `pnpm check:security-trust`

This ensures the canonical authz truth stays in `core/security`, the retired gateway authz
files do not reappear, and the trust/capability anchors remain visible.
