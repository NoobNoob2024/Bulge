---
summary: "Canonical definitions for connector, provider, app, skill, and plugin-runtime resources"
read_when:
  - You are classifying extension resources
  - You are updating connector catalog, plugin lifecycle, or install UX
title: "Resource Taxonomy"
---

# Resource taxonomy

Bulge uses one canonical resource taxonomy for extension-facing surfaces:

- `connector`
  - Owns live channel attachment and message transport surfaces.
- `provider`
  - Owns model, speech, media, or web-search provider execution surfaces.
- `app`
  - Owns installable application/tool surfaces exposed to operators or agents.
- `skill`
  - Owns packaged skill content and its install/eligibility lifecycle.
- `plugin-runtime`
  - Owns plugin runtime support that is neither a connector, provider, nor app surface.

## Boundaries

- `connector` belongs in the `Connect` surface when the operator is attaching live devices, nodes, or channels.
- `provider`, `app`, `skill`, and installable `connector` resources belong in the `Connector` surface when the operator is installing, enabling, or inspecting resources.
- `plugin-runtime` is not a top-level operator category; it exists to describe runtime ownership and lifecycle truth.

## Ownership notes

- A single plugin runtime may export one or more channel ids, provider ids, or tools, but the catalog surface must still classify it into exactly one canonical resource kind.
- Connector-facing catalog entries must expose a stable `resourceId` for the resource being installed or reviewed. If the resource is backed by a plugin runtime, that runtime identity is surfaced separately as `runtimeId`.
- Skills are catalog resources, not plugin runtimes.
- Provider execution ownership is separate from connector attachment ownership.
