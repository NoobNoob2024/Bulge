import type { ChannelsStatusSnapshot, ConfigSnapshot, LogEntry } from "../../types.ts";

export function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function topLevelKeys(snapshot: ConfigSnapshot | null): string[] {
  const config = asObject(snapshot?.config);
  return config ? Object.keys(config).toSorted((a, b) => a.localeCompare(b)) : [];
}

export function pickConfigKeys(snapshot: ConfigSnapshot | null, keys: readonly string[]): string[] {
  const config = asObject(snapshot?.config);
  if (!config) {
    return [];
  }
  return keys.filter((key) => key in config);
}

export function formatList(values: string[], empty: string): string {
  return values.length > 0 ? values.map((value) => `- \`${value}\``).join("\n") : empty;
}

export function summarizeChannels(snapshot: ChannelsStatusSnapshot | null) {
  if (!snapshot) {
    return { accounts: 0, connected: 0, labels: [] as string[] };
  }
  const labels: string[] = [];
  let accounts = 0;
  let connected = 0;
  for (const channelId of snapshot.channelOrder ?? []) {
    const label = snapshot.channelLabels?.[channelId] ?? channelId;
    const channelAccounts = snapshot.channelAccounts?.[channelId] ?? [];
    accounts += channelAccounts.length;
    connected += channelAccounts.filter((entry) => entry.connected).length;
    if (channelAccounts.length > 0) {
      labels.push(`${label} (${channelAccounts.length})`);
    }
  }
  return { accounts, connected, labels };
}

export function summarizeNodes(payload: unknown): Array<{ id: string; online: string }> {
  const rows = asObject(payload)?.nodes;
  if (!rows || typeof rows !== "object") {
    return [];
  }
  return Object.entries(rows as Record<string, unknown>).map(([id, value]) => {
    const row = asObject(value);
    const online =
      typeof row?.online === "boolean"
        ? row.online
          ? "online"
          : "offline"
        : typeof row?.connected === "boolean"
          ? row.connected
            ? "online"
            : "offline"
          : "unknown";
    return { id, online };
  });
}

export function formatLogEntry(entry: LogEntry): string {
  const level = entry.level ? entry.level.toUpperCase() : "LOG";
  const message = entry.message || entry.raw;
  const subsystem = entry.subsystem ? ` ${entry.subsystem}` : "";
  return `- [${level}]${subsystem} ${message}`;
}

export function splitArgs(args: string): string[] {
  return args
    .trim()
    .split(/\s+/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function tailArgs(args: string, count: number): string {
  const parts = splitArgs(args);
  return parts.slice(count).join(" ").trim();
}

export function prettyJson(value: unknown): string {
  return `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}
