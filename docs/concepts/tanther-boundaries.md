---
summary: "Canonical responsibility split between Tanther's five layers and the Bulge product shell"
read_when:
  - You are working across Tanther and Bulge boundaries
  - You need to know which layer owns authority vs presentation
title: "Tanther Boundaries"
---

# Tanther boundaries

Bulge (Suit for Tanther) is not the kernel. Tanther is the authority stack.

The canonical split is:

- `Tanther core`
  - Owns execution authority, state authority, guard authority, receipt/evidence/rollback authority, workflow/sub-agent/provenance contracts.
- `Tanther function`
  - Owns surface-to-canonical mapping, reviewer-safe shaping, secret-safe shaping, model-safe shaping, and transport-safe presentation contracts.
- `Tanther expansion`
  - Owns installable capability metadata, connector/provider/app/skill packs, compatibility metadata, and optional-pack/installable-pack contracts.
- `Tanther GNU(auto)`
  - Owns automation, routing, workflow drafting, diagnostics, maintenance, installation execution, and other non-UI operator automation.
- `Tanther GNU(interact)`
  - Owns the thin interaction surfaces that collect input and present bounded outcomes.

Bulge owns the upper-layer product shell only:

- gateway transport surfaces
- browser control and dashboard hosting
- channel integrations and device/node attachment surfaces
- operator-facing UX built on top of Tanther contracts

## Negative boundaries

Bulge must not be the final owner of:

- execution legitimacy
- workflow truth
- route truth
- post-exec authority truth
- approval legitimacy

Those belong to Tanther contracts and Tanther-backed authority bridges.

## Shell mapping

In practice, the current shell split is:

- `Bulge gateway / CLI / browser / dashboard`
  - product shell, transport, and operator surfaces
- `Tanther`
  - kernel authority and bounded automation/interact layers

If a change would make Bulge decide whether an action is legitimate, that change is crossing the boundary in the wrong direction.
