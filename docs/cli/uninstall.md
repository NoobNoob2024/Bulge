---
summary: "CLI reference for `bulge uninstall` (remove gateway service + local data)"
read_when:
  - You want to remove the gateway service and/or local state
  - You want a dry-run first
title: "uninstall"
---

# `bulge uninstall`

Uninstall the gateway service + local data (CLI remains).

```bash
bulge backup create
bulge uninstall
bulge uninstall --all --yes
bulge uninstall --dry-run
```

Run `bulge backup create` first if you want a restorable snapshot before removing state or workspaces.
