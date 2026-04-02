---
summary: "CLI reference for `bulge reset` (reset local state/config)"
read_when:
  - You want to wipe local state while keeping the CLI installed
  - You want a dry-run of what would be removed
title: "reset"
---

# `bulge reset`

Reset local config/state (keeps the CLI installed).

```bash
bulge backup create
bulge reset
bulge reset --dry-run
bulge reset --scope config+creds+sessions --yes --non-interactive
```

Run `bulge backup create` first if you want a restorable snapshot before removing local state.
