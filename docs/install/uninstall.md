---
summary: "Uninstall Bulge completely (CLI, service, state, workspace)"
read_when:
  - You want to remove Bulge from a machine
  - The gateway service is still running after uninstall
title: "Uninstall"
---

# Uninstall

Two paths:

- **Easy path** if `bulge` is still installed.
- **Manual service removal** if the CLI is gone but the service is still running.

## Easy path (CLI still installed)

Recommended: use the built-in uninstaller:

```bash
bulge uninstall
```

Non-interactive (automation / npx):

```bash
bulge uninstall --all --yes --non-interactive
npx -y bulge uninstall --all --yes --non-interactive
```

Manual steps (same result):

1. Stop the gateway service:

```bash
bulge gateway stop
```

2. Uninstall the gateway service (launchd/systemd/schtasks):

```bash
bulge gateway uninstall
```

3. Delete state + config:

```bash
rm -rf "${BULGE_STATE_DIR:-$HOME/.bulge}"
```

If you set `BULGE_CONFIG_PATH` to a custom location outside the state dir, delete that file too.

4. Delete your workspace (optional, removes agent files):

```bash
rm -rf ~/.bulge/workspace
```

5. Remove the CLI install (pick the one you used):

```bash
npm rm -g bulge
pnpm remove -g bulge
bun remove -g bulge
```

6. If you installed the macOS app:

```bash
rm -rf /Applications/Bulge.app
```

Notes:

- If you used profiles (`--profile` / `BULGE_PROFILE`), repeat step 3 for each state dir (defaults are `~/.bulge-<profile>`).
- In remote mode, the state dir lives on the **gateway host**, so run steps 1-4 there too.

## Manual service removal (CLI not installed)

Use this if the gateway service keeps running but `bulge` is missing.

### macOS (launchd)

Default label is `ai.bulge.gateway` (or `ai.bulge.<profile>`; legacy `com.bulge.*` may still exist):

```bash
launchctl bootout gui/$UID/ai.bulge.gateway
rm -f ~/Library/LaunchAgents/ai.bulge.gateway.plist
```

If you used a profile, replace the label and plist name with `ai.bulge.<profile>`. Remove any legacy `com.bulge.*` plists if present.

### Linux (systemd user unit)

Default unit name is `bulge-gateway.service` (or `bulge-gateway-<profile>.service`):

```bash
systemctl --user disable --now bulge-gateway.service
rm -f ~/.config/systemd/user/bulge-gateway.service
systemctl --user daemon-reload
```

### Windows (Scheduled Task)

Default task name is `Bulge Gateway` (or `Bulge Gateway (<profile>)`).
The task script lives under your state dir.

```powershell
schtasks /Delete /F /TN "Bulge Gateway"
Remove-Item -Force "$env:USERPROFILE\.bulge\gateway.cmd"
```

If you used a profile, delete the matching task name and `~\.bulge-<profile>\gateway.cmd`.

## Normal install vs source checkout

### Normal install (install.sh / npm / pnpm / bun)

If you used `https://bulge.ai/install.sh` or `install.ps1`, the CLI was installed with `npm install -g bulge@latest`.
Remove it with `npm rm -g bulge` (or `pnpm remove -g` / `bun remove -g` if you installed that way).

### Source checkout (git clone)

If you run from a repo checkout (`git clone` + `bulge ...` / `bun run bulge ...`):

1. Uninstall the gateway service **before** deleting the repo (use the easy path above or manual service removal).
2. Delete the repo directory.
3. Remove state + workspace as shown above.
