import type { ConfigSnapshot, HealthSummary, SessionsListResult } from "../../types.ts";
import {
  asString,
  asObject,
  formatList,
  pickConfigKeys,
  prettyJson,
  topLevelKeys,
  splitArgs,
} from "./shared.ts";
import type { ToolCommandContext } from "./tool-types.ts";

const COMMUNICATION_KEYS = ["channels", "messages", "broadcast", "talk", "audio"] as const;
const APPEARANCE_KEYS = ["ui", "wizard", "__appearance__"] as const;

function resolveConfigSection(snapshot: ConfigSnapshot | null, key: string): unknown {
  return asObject(snapshot?.config)?.[key] ?? null;
}

async function loadConfigSnapshot(context: ToolCommandContext): Promise<ConfigSnapshot> {
  return await context.client.request<ConfigSnapshot>("config.get", {});
}

function renderSectionTool(
  title: string,
  snapshot: ConfigSnapshot | null,
  candidateKeys: readonly string[],
  args: string,
): string {
  const parts = splitArgs(args);
  const verb = parts[0]?.toLowerCase() ?? "";
  if (verb === "show" || verb === "raw") {
    const section = parts[1];
    if (!section) {
      return `Usage: \`/${title.toLowerCase().split(" ")[0]} ${verb} <section>\``;
    }
    if (!candidateKeys.includes(section)) {
      return `${title}\n- Unknown section: \`${section}\``;
    }
    return [`**${title} / ${section}**`, prettyJson(resolveConfigSection(snapshot, section))].join(
      "\n",
    );
  }
  const keys = pickConfigKeys(snapshot, candidateKeys);
  return [
    `**${title}**`,
    `- Present sections: **${keys.length}**`,
    formatList(keys, `- No ${title.toLowerCase()} sections found.`),
  ].join("\n");
}

export async function executeFunctionTool(context: ToolCommandContext): Promise<string> {
  const parts = splitArgs(context.args);
  const scope = parts[0]?.toLowerCase() ?? "status";
  const scopeArgs = parts.slice(1).join(" ");
  switch (context.commandName) {
    case "workspace": {
      if (scope === "status") {
        const [status, health, sessions, usage] = await Promise.all([
          context.client.request("status", {}),
          context.client.request<HealthSummary>("health", {}),
          context.client.request<SessionsListResult>("sessions.list", {}),
          context.client
            .request("sessions.usage", { startDate: null, endDate: null })
            .catch(() => null),
        ]);
        const sessionCount = sessions?.sessions?.length ?? 0;
        const usageTotals = asObject(asObject(usage)?.totals);
        const totalTokens =
          typeof usageTotals?.totalTokens === "number" ? usageTotals.totalTokens : null;
        const statusObj = asObject(status);
        const healthSummary = health ?? { ok: false, agents: [], sessions: { count: 0 } };
        return [
          "**Workspace Status**",
          `- Health: **${healthSummary.ok ? "ok" : "degraded"}**`,
          `- Default agent: \`${healthSummary.defaultAgentId || "main"}\``,
          `- Live sessions: **${sessionCount}**`,
          `- Health snapshot sessions: **${healthSummary.sessions?.count ?? 0}**`,
          `- Agent count: **${healthSummary.agents?.length ?? 0}**`,
          `- Usage tokens: **${totalTokens ?? "n/a"}**`,
          `- Gateway state: \`${asString(statusObj?.state, "unknown")}\``,
          `- Current session: \`${context.sessionKey}\``,
        ].join("\n");
      }
      if (scope === "config") {
        const sectionVerb = parts[1]?.toLowerCase() ?? "";
        const section = parts[2];
        if (sectionVerb === "apply") {
          await context.client.request("config.apply", { sessionKey: context.sessionKey });
          return `**Config Apply Requested**\n- Session \`${context.sessionKey}\` asked gateway to apply config.`;
        }
        if (sectionVerb === "show" || sectionVerb === "raw") {
          if (!section) {
            return "Usage: `/workspace config show <section>`";
          }
          const snapshot = await loadConfigSnapshot(context);
          return [
            `**Configuration / ${section}**`,
            prettyJson(resolveConfigSection(snapshot, section)),
          ].join("\n");
        }
        const snapshot = await loadConfigSnapshot(context);
        const keys = topLevelKeys(snapshot);
        return [
          "**Configuration Summary**",
          `- Top-level sections: **${keys.length}**`,
          formatList(keys, "- No config sections found."),
        ].join("\n");
      }
      if (scope === "communications") {
        const snapshot = await loadConfigSnapshot(context);
        return renderSectionTool("Communications Config", snapshot, COMMUNICATION_KEYS, scopeArgs);
      }
      if (scope === "appearance") {
        const snapshot = await loadConfigSnapshot(context);
        return renderSectionTool("Appearance Config", snapshot, APPEARANCE_KEYS, scopeArgs);
      }
      return [
        "**Workspace Tool**",
        "- `/workspace status`",
        "- `/workspace config`",
        "- `/workspace config show <section>`",
        "- `/workspace config apply`",
        "- `/workspace communications [show|raw] <section>`",
        "- `/workspace appearance [show|raw] <section>`",
      ].join("\n");
    }
    default:
      return "**Function Tools**\n- `/workspace`";
  }
}
