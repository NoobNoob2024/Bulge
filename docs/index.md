---
summary: "Bulge is a multi-channel gateway for AI agents that runs on any OS."
read_when:
  - Introducing Bulge to newcomers
title: "Bulge"
---

# Bulge 🦞

<p align="center">
    <img
        src="/assets/bulge-logo-text-dark.png"
        alt="Bulge"
        width="500"
        class="dark:hidden"
    />
    <img
        src="/assets/bulge-logo-text.png"
        alt="Bulge"
        width="500"
        class="hidden dark:block"
    />
</p>

> _"EXFOLIATE! EXFOLIATE!"_ — A space lobster, probably

<p align="center">
  <strong>Any OS gateway for AI agents across WhatsApp, Telegram, Discord, iMessage, and more.</strong><br />
  Send a message, get an agent response from your pocket. Plugins add Mattermost and more.
</p>

<Columns>
  <Card title="Get Started" href="/start/getting-started" icon="rocket">
    Install Bulge and bring up the Gateway in minutes.
  </Card>
  <Card title="Run Onboarding" href="/start/wizard" icon="sparkles">
    Guided setup with `bulge onboard` and pairing flows.
  </Card>
  <Card title="Open the Control UI" href="/web/control-ui" icon="layout-dashboard">
    Launch the browser dashboard for chat, config, and sessions.
  </Card>
</Columns>

## What is Bulge?

Bulge is a **self-hosted gateway** that connects your favorite chat apps — WhatsApp, Telegram, Discord, iMessage, and more — to AI coding agents like Pi. You run a single Gateway process on your own machine (or a server), and it becomes the bridge between your messaging apps and an always-available AI assistant.

**Who is it for?** Developers and power users who want a personal AI assistant they can message from anywhere — without giving up control of their data or relying on a hosted service.

**What makes it different?**

- **Self-hosted**: runs on your hardware, your rules
- **Multi-channel**: one Gateway serves WhatsApp, Telegram, Discord, and more simultaneously
- **Agent-native**: built for coding agents with tool use, sessions, memory, and multi-agent routing
- **Open source**: MIT licensed, community-driven

**What do you need?** Node 24 (recommended), or Node 22 LTS (`22.16+`) for compatibility, an API key from your chosen provider, and 5 minutes. For best quality and security, use the strongest latest-generation model available.

## How it works

```mermaid
flowchart LR
  A["Chat apps + plugins"] --> B["Gateway"]
  B --> C["Pi agent"]
  B --> D["CLI"]
  B --> E["Web Control UI"]
  B --> F["macOS app"]
  B --> G["iOS and Android nodes"]
```

The Gateway is the single source of truth for sessions, routing, and channel connections.

## Key capabilities

<Columns>
  <Card title="Multi-channel gateway" icon="network">
    WhatsApp, Telegram, Discord, and iMessage with a single Gateway process.
  </Card>
  <Card title="Plugin channels" icon="plug">
    Add Mattermost and more with extension packages.
  </Card>
  <Card title="Multi-agent routing" icon="route">
    Isolated sessions per agent, workspace, or sender.
  </Card>
  <Card title="Media support" icon="image">
    Send and receive images, audio, and documents.
  </Card>
  <Card title="Web Control UI" icon="monitor">
    Browser dashboard for chat, config, sessions, and nodes.
  </Card>
  <Card title="Mobile nodes" icon="smartphone">
    Pair iOS and Android nodes for Canvas, camera, and voice-enabled workflows.
  </Card>
</Columns>

## Quick start

<Steps>
  <Step title="Install Bulge">
    ```bash
    npm install -g bulge@latest
    ```
  </Step>
  <Step title="Onboard and install the service">
    ```bash
    bulge onboard --install-daemon
    ```
  </Step>
  <Step title="Pair WhatsApp and start the Gateway">
    ```bash
    bulge channels login
    bulge gateway --port 18789
    ```
  </Step>
</Steps>

Need the full install and dev setup? See [Quick start](/start/quickstart).

## Dashboard

Open the browser Control UI after the Gateway starts.

- Local default: [http://127.0.0.1:18789/](http://127.0.0.1:18789/)
- Remote access: [Web surfaces](/web) and [Tailscale](/gateway/tailscale)

<p align="center">
  <img src="/whatsapp-bulge.jpg" alt="Bulge" width="420" />
</p>

## Configuration (optional)

Config lives at `~/.bulge/bulge.json`.

- If you **do nothing**, Bulge uses the bundled Pi binary in RPC mode with per-sender sessions.
- If you want to lock it down, start with `channels.whatsapp.allowFrom` and (for groups) mention rules.

Example:

```json5
{
  channels: {
    whatsapp: {
      allowFrom: ["+15555550123"],
      groups: { "*": { requireMention: true } },
    },
  },
  messages: { groupChat: { mentionPatterns: ["@bulge"] } },
}
```

## Start here

<Columns>
  <Card title="Docs hubs" href="/start/hubs" icon="book-open">
    All docs and guides, organized by use case.
  </Card>
  <Card title="Configuration" href="/gateway/configuration" icon="settings">
    Core Gateway settings, tokens, and provider config.
  </Card>
  <Card title="Remote access" href="/gateway/remote" icon="globe">
    SSH and tailnet access patterns.
  </Card>
  <Card title="Channels" href="/channels/telegram" icon="message-square">
    Channel-specific setup for WhatsApp, Telegram, Discord, and more.
  </Card>
  <Card title="Nodes" href="/nodes" icon="smartphone">
    iOS and Android nodes with pairing, Canvas, camera, and device actions.
  </Card>
  <Card title="Help" href="/help" icon="life-buoy">
    Common fixes and troubleshooting entry point.
  </Card>
</Columns>

## Architecture boundaries

<Columns>
  <Card title="Tanther boundaries" href="/concepts/tanther-boundaries" icon="layers">
    Canonical split between Tanther's five layers and the Bulge shell.
  </Card>
  <Card title="Source layout" href="/concepts/source-layout" icon="folder-tree">
    Canonical source-tree map for the five layer roots and legacy host roots.
  </Card>
  <Card title="Bulge shell" href="/concepts/bulge-shell" icon="layers-3">
    Canonical shell ownership, bridge points, and non-ownership boundaries.
  </Card>
  <Card title="Cross-cutting core" href="/concepts/cross-cutting" icon="git-branch-plus">
    Canonical home for shared helpers, routing truth, and ambient type shims.
  </Card>
  <Card title="Runtime boundaries" href="/concepts/runtime-boundaries" icon="shield-half">
    Canonical split between core Tanther adapters, runtime roots, and fail-closed guards.
  </Card>
  <Card title="Security and trust" href="/concepts/security-trust" icon="shield-check">
    Canonical home for gateway authz truth, plugin trust anchors, and capability gates.
  </Card>
  <Card title="Final closeout" href="/concepts/final-closeout" icon="shield-check">
    Repository-wide migration seal for retired shells, CLI entrypoints, and closeout guards.
  </Card>
  <Card title="Operational closeout" href="/concepts/operational-closeout" icon="package-check">
    Final release artifact, stable suite, and operational gate after the migration.
  </Card>
  <Card title="Surface boundaries" href="/web/surface-boundaries" icon="layout-panel-left">
    Canonical split between chat, usage, connect, connector, and the tool libraries.
  </Card>
  <Card title="Optional packs" href="/plugins/optional-packs" icon="package-plus">
    Canonical strategy for installable packs, runtime overlay, and resource delivery.
  </Card>
</Columns>

## Learn more

<Columns>
  <Card title="Full feature list" href="/concepts/features" icon="list">
    Complete channel, routing, and media capabilities.
  </Card>
  <Card title="Multi-agent routing" href="/concepts/multi-agent" icon="route">
    Workspace isolation and per-agent sessions.
  </Card>
  <Card title="Security" href="/gateway/security" icon="shield">
    Tokens, allowlists, and safety controls.
  </Card>
  <Card title="Troubleshooting" href="/gateway/troubleshooting" icon="wrench">
    Gateway diagnostics and common errors.
  </Card>
  <Card title="About and credits" href="/reference/credits" icon="info">
    Project origins, contributors, and license.
  </Card>
</Columns>
