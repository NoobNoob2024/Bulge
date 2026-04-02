---
summary: "CLI reference for `bulge logs` (tail gateway logs via RPC)"
read_when:
  - You need to tail Gateway logs remotely (without SSH)
  - You want JSON log lines for tooling
title: "logs"
---

# `bulge logs`

Tail Gateway file logs over RPC (works in remote mode).

Related:

- Logging overview: [Logging](/logging)

## Examples

```bash
bulge logs
bulge logs --follow
bulge logs --json
bulge logs --limit 500
bulge logs --local-time
bulge logs --follow --local-time
```

Use `--local-time` to render timestamps in your local timezone.
