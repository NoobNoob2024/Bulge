---
summary: "Canonical boundary between the four public UI surfaces and the constitutional tool libraries"
read_when:
  - You are changing the browser UI navigation or command palette
  - You need to know what belongs in chat, usage, connect, connector, or the tool libraries
title: "Surface Boundaries"
---

# Surface boundaries

The browser UI now exposes exactly four public surfaces:

- `chat`
- `usage`
- `connect`
- `connector`

Everything else belongs in tool libraries, not in public tabs.

## Public surfaces

### `chat`

Owns:

- conversation UI
- session picking
- local command invocation entrypoints
- bounded presentation of assistant roster and chat session state

Does not own:

- connector catalog truth
- connect attachment truth
- runtime automation truth

### `usage`

Owns:

- usage summary
- minimal API key / usage config entry

Does not own:

- full config editor
- runtime update executor internals
- connector or connect state

### `connect`

Owns:

- live device attachment state
- live node attachment state
- live channel attachment state

Does not own:

- installable resource catalog
- app or skill installation
- provider/app metadata browsing

### `connector`

Owns:

- installable resource catalog
- connector/provider/app/skill inventory
- lifecycle presentation for installed resources

Does not own:

- live device/node/channel attachment state
- chat sessions
- runtime automation shell

## Tool libraries

The removed control-surface capabilities now live in constitutional tool libraries:

- `function tools`
  - workspace/status/config/communications/appearance style commands
- `expansion tools`
  - connector catalog and skill-oriented commands
- `gnu-auto tools`
  - runtime, attachment, schedule, assistant, diagnostics, and maintenance commands

## Command boundary

Command palette and slash commands are not hidden pages.

They are tool entrypoints into the constitutional tool libraries. If a feature needs a full operator tab to exist, it is probably in the wrong layer.
