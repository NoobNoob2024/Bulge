---
summary: "CLI reference for `bulge config` (get/set/unset/file/validate)"
read_when:
  - You want to read or edit config non-interactively
title: "config"
---

# `bulge config`

Config helpers: get/set/unset/validate values by path and print the active
config file. Run without a subcommand to open
the configure wizard (same as `bulge configure`).

## Examples

```bash
bulge config file
bulge config get browser.executablePath
bulge config set browser.executablePath "/usr/bin/google-chrome"
bulge config set agents.defaults.heartbeat.every "2h"
bulge config set agents.list[0].tools.exec.node "node-id-or-name"
bulge config unset tools.web.search.apiKey
bulge config validate
bulge config validate --json
```

## Paths

Paths use dot or bracket notation:

```bash
bulge config get agents.defaults.workspace
bulge config get agents.list[0].id
```

Use the agent list index to target a specific agent:

```bash
bulge config get agents.list
bulge config set agents.list[1].tools.exec.node "node-id-or-name"
```

## Values

Values are parsed as JSON5 when possible; otherwise they are treated as strings.
Use `--strict-json` to require JSON5 parsing. `--json` remains supported as a legacy alias.

```bash
bulge config set agents.defaults.heartbeat.every "0m"
bulge config set gateway.port 19001 --strict-json
bulge config set channels.whatsapp.groups '["*"]' --strict-json
```

## Subcommands

- `config file`: Print the active config file path (resolved from `BULGE_CONFIG_PATH` or default location).

Restart the gateway after edits.

## Validate

Validate the current config against the active schema without starting the
gateway.

```bash
bulge config validate
bulge config validate --json
```
