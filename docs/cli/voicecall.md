---
summary: "CLI reference for `bulge voicecall` (voice-call plugin command surface)"
read_when:
  - You use the voice-call plugin and want the CLI entry points
  - You want quick examples for `voicecall call|continue|status|tail|expose`
title: "voicecall"
---

# `bulge voicecall`

`voicecall` is a plugin-provided command. It only appears if the voice-call plugin is installed and enabled.

Primary doc:

- Voice-call plugin: [Voice Call](/plugins/voice-call)

## Common commands

```bash
bulge voicecall status --call-id <id>
bulge voicecall call --to "+15555550123" --message "Hello" --mode notify
bulge voicecall continue --call-id <id> --message "Any questions?"
bulge voicecall end --call-id <id>
```

## Exposing webhooks (Tailscale)

```bash
bulge voicecall expose --mode serve
bulge voicecall expose --mode funnel
bulge voicecall expose --mode off
```

Security note: only expose the webhook endpoint to networks you trust. Prefer Tailscale Serve over Funnel when possible.
