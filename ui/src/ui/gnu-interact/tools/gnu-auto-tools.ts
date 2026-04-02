import type {
  AgentsListResult,
  ChannelsStatusSnapshot,
  ConfigSnapshot,
  HealthSummary,
  LogEntry,
  SessionsListResult,
  ToolsCatalogResult,
} from "../../types.ts";
import {
  asObject,
  asNumber,
  asString,
  formatLogEntry,
  formatList,
  pickConfigKeys,
  splitArgs,
  summarizeChannels,
  summarizeNodes,
  tailArgs,
} from "./shared.ts";
import type { ToolCommandContext } from "./tool-types.ts";

const AUTOMATION_KEYS = ["commands", "hooks", "bindings", "cron", "approvals", "plugins"] as const;

function parseLogEntries(res: unknown): LogEntry[] {
  const lines = Array.isArray(asObject(res)?.lines)
    ? ((asObject(res)?.lines as unknown[]) ?? [])
    : [];
  return lines
    .filter((line): line is string => typeof line === "string")
    .map((line) => ({ raw: line, message: line, level: inferLogLevel(line) }));
}

function inferLogLevel(line: string): LogEntry["level"] {
  const lower = line.toLowerCase();
  if (lower.includes(" fatal ")) {
    return "fatal";
  }
  if (lower.includes(" error ")) {
    return "error";
  }
  if (lower.includes(" warn ")) {
    return "warn";
  }
  if (lower.includes(" debug ")) {
    return "debug";
  }
  if (lower.includes(" trace ")) {
    return "trace";
  }
  return "info";
}

function filterLogs(entries: LogEntry[], args: string): { title: string; rows: LogEntry[] } {
  const parts = splitArgs(args);
  const verb = parts[0]?.toLowerCase() ?? "";
  if (verb === "level") {
    const level = parts[1]?.toLowerCase() ?? "";
    return {
      title: `Logs / level ${level}`,
      rows: entries.filter((entry) => entry.level === level),
    };
  }
  if (verb === "grep") {
    const needle = tailArgs(args, 1).toLowerCase();
    return {
      title: `Logs / grep ${needle}`,
      rows: entries.filter((entry) => (entry.message ?? entry.raw).toLowerCase().includes(needle)),
    };
  }
  return { title: "Logs", rows: entries };
}

export async function executeGnuAutoTool(context: ToolCommandContext): Promise<string> {
  const parts = splitArgs(context.args);
  const scope = parts[0]?.toLowerCase() ?? "";
  switch (context.commandName) {
    case "connect": {
      const target = scope || "overview";
      const action = parts[1]?.toLowerCase() ?? "";
      if (target === "channels" && action === "probe") {
        const snapshot = await context.client.request<ChannelsStatusSnapshot | null>(
          "channels.status",
          {
            probe: true,
            timeoutMs: 8000,
          },
        );
        const summary = summarizeChannels(snapshot);
        return [
          "**Connect / Channels / Probe**",
          `- Accounts configured: **${summary.accounts}**`,
          `- Accounts connected: **${summary.connected}**`,
          `- Channels attached: **${summary.labels.length}**`,
        ].join("\n");
      }
      if (target === "channels" && action === "whatsapp-start") {
        const force = parts.includes("--force");
        const res = await context.client.request<{ message?: string; qrDataUrl?: string }>(
          "web.login.start",
          {
            force,
            timeoutMs: 30000,
          },
        );
        return [
          "**Connect / Channels / WhatsApp Start**",
          `- Force: **${force ? "yes" : "no"}**`,
          `- Message: ${res.message ?? "started"}`,
          `- QR ready: **${res.qrDataUrl ? "yes" : "no"}**`,
        ].join("\n");
      }
      if (target === "channels" && action === "whatsapp-wait") {
        const res = await context.client.request<{ message?: string; connected?: boolean }>(
          "web.login.wait",
          {
            timeoutMs: 120000,
          },
        );
        return [
          "**Connect / Channels / WhatsApp Wait**",
          `- Connected: **${res.connected ? "yes" : "no"}**`,
          `- Message: ${res.message ?? "waiting"}`,
        ].join("\n");
      }
      if (target === "channels" && action === "whatsapp-logout") {
        await context.client.request("channels.logout", { channel: "whatsapp" });
        return "**Connect / Channels / WhatsApp Logout**\n- Logged out.";
      }
      if (target === "channels") {
        const snapshot = await context.client.request<ChannelsStatusSnapshot | null>(
          "channels.status",
          {
            probe: true,
          },
        );
        const summary = summarizeChannels(snapshot);
        return [
          "**Connect / Channels**",
          `- Accounts configured: **${summary.accounts}**`,
          `- Accounts connected: **${summary.connected}**`,
          `- Channels attached: **${summary.labels.length}**`,
          summary.labels.length > 0
            ? summary.labels.map((entry) => `- ${entry}`).join("\n")
            : "- No attached channel accounts.",
        ].join("\n");
      }
      if (target === "devices") {
        const payload = await context.client.request("system-presence", {});
        const presence = Array.isArray(asObject(payload)?.presence)
          ? ((asObject(payload)?.presence as unknown[]) ?? [])
          : Array.isArray(payload)
            ? (payload as unknown[])
            : [];
        return [
          "**Connect / Devices**",
          `- Presence entries: **${presence.length}**`,
          ...presence.slice(0, 10).map((entry) => {
            const row = asObject(entry);
            const label = asString(row?.label, asString(row?.id, asString(row?.name, "presence")));
            const status = asString(row?.status, asString(row?.state, "unknown"));
            return `- \`${label}\` — ${status}`;
          }),
        ].join("\n");
      }
      if (target === "nodes" && action === "approve") {
        const requestId = parts[2];
        if (!requestId) {
          return "Usage: `/connect nodes approve <request-id>`";
        }
        await context.client.request("device.pair.approve", { requestId });
        return `**Connect / Nodes**\n- Approved request \`${requestId}\`.`;
      }
      if (target === "nodes" && action === "reject") {
        const requestId = parts[2];
        if (!requestId) {
          return "Usage: `/connect nodes reject <request-id>`";
        }
        await context.client.request("device.pair.reject", { requestId });
        return `**Connect / Nodes**\n- Rejected request \`${requestId}\`.`;
      }
      if (target === "nodes") {
        const payload = await context.client.request("node.list", {});
        const rows = summarizeNodes(payload);
        return [
          "**Connect / Nodes**",
          `- Nodes: **${rows.length}**`,
          ...rows.slice(0, 12).map((row) => `- \`${row.id}\` — ${row.online}`),
        ].join("\n");
      }
      const [channels, nodes, devices] = await Promise.all([
        context.client
          .request<ChannelsStatusSnapshot | null>("channels.status", { probe: true })
          .catch(() => null),
        context.client.request("node.list", {}).catch(() => null),
        context.client.request("system-presence", {}).catch(() => null),
      ]);
      const channelSummary = summarizeChannels(channels);
      const nodeRows = summarizeNodes(nodes);
      const presence = Array.isArray(asObject(devices)?.presence)
        ? ((asObject(devices)?.presence as unknown[]) ?? [])
        : Array.isArray(devices)
          ? (devices as unknown[])
          : [];
      return [
        "**Connect Operations**",
        `- Channel accounts: **${channelSummary.accounts}**`,
        `- Connected channels: **${channelSummary.connected}**`,
        `- Nodes visible: **${nodeRows.length}**`,
        `- Device presence: **${presence.length}**`,
        "- Installable connector resources live in `/connector`.",
        "- `/connect channels`",
        "- `/connect devices`",
        "- `/connect nodes`",
      ].join("\n");
    }
    case "session": {
      const verb = scope || "list";
      if (verb === "delete") {
        const key = parts[1];
        if (!key) {
          return "Usage: `/session delete <key>`";
        }
        await context.client.request("sessions.delete", { key, deleteTranscript: true });
        return `**Session Deleted**\n- Removed \`${key}\`.`;
      }
      if (verb === "label") {
        const key = parts[1];
        const label = tailArgs(context.args, 2);
        if (!key || !label) {
          return "Usage: `/session label <key> <label>`";
        }
        await context.client.request("sessions.patch", { key, label });
        return `**Session Updated**\n- \`${key}\` label set to ${label}.`;
      }
      const sessions = await context.client.request<SessionsListResult>("sessions.list", {});
      const rows = sessions?.sessions ?? [];
      return [
        "**Session Operations**",
        `- Total sessions: **${rows.length}**`,
        ...rows.slice(0, 12).map((row) => {
          const key = row.key ?? "session";
          const model = row.model ?? "default";
          const total = row.totalTokens ?? row.inputTokens ?? 0;
          return `- \`${key}\` — ${model} · ${total} tokens`;
        }),
      ].join("\n");
    }
    case "schedule": {
      const verb = scope || "list";
      if (verb === "run") {
        const id = parts[1];
        if (!id) {
          return "Usage: `/schedule run <job-id>`";
        }
        await context.client.request("cron.run", { id, mode: "force" });
        return `**Schedule Run Requested**\n- Job \`${id}\` triggered.`;
      }
      if (verb === "enable" || verb === "disable") {
        const id = parts[1];
        if (!id) {
          return `Usage: \`/schedule ${verb} <job-id>\``;
        }
        await context.client.request("cron.update", { id, patch: { enabled: verb === "enable" } });
        return `**Schedule Updated**\n- Job \`${id}\` ${verb}d.`;
      }
      if (verb === "remove") {
        const id = parts[1];
        if (!id) {
          return "Usage: `/schedule remove <job-id>`";
        }
        await context.client.request("cron.remove", { id });
        return `**Schedule Removed**\n- Job \`${id}\` removed.`;
      }
      const [status, jobs] = await Promise.all([
        context.client.request("cron.status", {}),
        context.client.request("cron.list", { limit: 10, offset: 0, includeDisabled: true }),
      ]);
      const statusObj = asObject(status);
      const jobsList = (asObject(jobs)?.jobs as Array<Record<string, unknown>> | undefined) ?? [];
      return [
        "**Schedule Operations**",
        `- Scheduler enabled: **${statusObj?.enabled === true ? "yes" : "no"}**`,
        `- Next wake: \`${asNumber(statusObj?.nextWakeAtMs) ?? "n/a"}\``,
        `- Listed jobs: **${jobsList.length}**`,
        ...jobsList
          .slice(0, 10)
          .map((job) => `- \`${asString(job.id, "job")}\` — ${asString(job.name, "unnamed")}`),
      ].join("\n");
    }
    case "assistant": {
      const verb = scope || "list";
      if (verb === "tools") {
        const agentId = parts[1];
        if (!agentId) {
          return "Usage: `/assistant tools <agent-id>`";
        }
        const catalog = await context.client.request<ToolsCatalogResult>("tools.catalog", {
          agentId,
          includePlugins: true,
        });
        const groups = catalog?.groups ?? [];
        return [
          `**Assistant Tools** \`${agentId}\``,
          `- Tool groups: **${groups.length}**`,
          ...groups
            .slice(0, 12)
            .map((group) => `- \`${group.id}\` — ${group.tools?.length ?? 0} tools`),
        ].join("\n");
      }
      const result = await context.client.request<AgentsListResult>("agents.list", {});
      const agents = result?.agents ?? [];
      return [
        "**Assistant Runtime**",
        `- Default assistant: \`${result?.defaultId ?? "main"}\``,
        `- Assistants: **${agents.length}**`,
        ...agents.map(
          (agent) => `- \`${agent.id}\` — ${agent.identity?.name || agent.name || agent.id}`,
        ),
      ].join("\n");
    }
    case "runtime": {
      const verb = scope || "status";
      if (verb === "automation") {
        const snapshot = await context.client.request<ConfigSnapshot>("config.get", {});
        const keys = pickConfigKeys(snapshot, AUTOMATION_KEYS);
        return [
          "**Runtime / Automation**",
          `- Present sections: **${keys.length}**`,
          formatList(keys, "- No automation sections found."),
        ].join("\n");
      }
      if (verb === "infrastructure") {
        const detail = parts[1]?.toLowerCase() ?? "";
        const [health, heartbeat, nodes, status] = await Promise.all([
          context.client.request<HealthSummary>("health", {}),
          context.client.request("last-heartbeat", {}).catch(() => null),
          context.client.request("node.list", {}).catch(() => null),
          context.client.request("status", {}).catch(() => null),
        ]);
        if (detail === "nodes") {
          const rows = summarizeNodes(nodes);
          return [
            "**Runtime / Infrastructure / Nodes**",
            `- Nodes visible: **${rows.length}**`,
            ...rows.slice(0, 12).map((row) => `- \`${row.id}\` — ${row.online}`),
          ].join("\n");
        }
        if (detail === "heartbeat") {
          const heartbeatObj = asObject(heartbeat);
          return `**Runtime / Infrastructure / Heartbeat**\n- Last heartbeat: \`${asNumber(heartbeatObj?.ts) ?? asString(heartbeatObj?.at, "n/a")}\``;
        }
        const statusObj = asObject(status);
        const heartbeatObj = asObject(heartbeat);
        return [
          "**Runtime / Infrastructure**",
          `- Health: **${health?.ok ? "ok" : "degraded"}**`,
          `- Gateway state: \`${asString(statusObj?.state, "unknown")}\``,
          `- Default assistant: \`${health?.defaultAgentId || "main"}\``,
          `- Nodes visible: **${summarizeNodes(nodes).length}**`,
          `- Last heartbeat: \`${asNumber(heartbeatObj?.ts) ?? asString(heartbeatObj?.at, "n/a")}\``,
        ].join("\n");
      }
      if (verb === "ai") {
        const [agents, models, skills, catalog] = await Promise.all([
          context.client.request<AgentsListResult>("agents.list", {}),
          context.client.request("models.list", { scope: "control-ui" }),
          context.client.request("skills.status", {}).catch(() => undefined),
          context.client
            .request<ToolsCatalogResult>("tools.catalog", { agentId: "main", includePlugins: true })
            .catch(() => null),
        ]);
        const modelsObj = asObject(models);
        const skillsObj = asObject(skills);
        const modelsCount = Array.isArray(modelsObj?.models)
          ? (modelsObj.models as unknown[]).length
          : 0;
        const toolGroups = catalog?.groups?.length ?? 0;
        const skillCount = Array.isArray(skillsObj?.skills)
          ? (skillsObj.skills as unknown[]).length
          : 0;
        return [
          "**Runtime / AI**",
          `- Assistants: **${agents?.agents?.length ?? 0}**`,
          `- Models: **${modelsCount}**`,
          `- Skills: **${skillCount}**`,
          `- Tool groups: **${toolGroups}**`,
        ].join("\n");
      }
      if (verb === "debug") {
        const action = parts[1]?.toLowerCase() ?? "";
        if (action === "call") {
          const method = parts[2];
          const rawParams = tailArgs(context.args, 3);
          if (!method) {
            return "Usage: `/runtime debug call <method> [json-params]`";
          }
          let params: unknown = {};
          if (rawParams) {
            try {
              params = JSON.parse(rawParams);
            } catch (err) {
              return `**Runtime / Debug Failed**\n- Invalid JSON params: ${String(err)}`;
            }
          }
          const result = await context.client.request(method, params);
          return [
            `**Runtime / Debug Call** \`${method}\``,
            "```json",
            JSON.stringify(result, null, 2),
            "```",
          ].join("\n");
        }
        const [status, health, models, heartbeat] = await Promise.all([
          context.client.request("status", {}),
          context.client.request("health", {}),
          context.client.request("models.list", { scope: "control-ui" }),
          context.client.request("last-heartbeat", {}),
        ]);
        const statusObj = asObject(status);
        const healthObj = asObject(health);
        const modelsObj = asObject(models);
        const heartbeatObj = asObject(heartbeat);
        const modelsCount = Array.isArray(modelsObj?.models)
          ? (modelsObj.models as unknown[]).length
          : 0;
        if (action === "models") {
          return `**Runtime / Debug / Models**\n- Models: **${modelsCount}**`;
        }
        if (action === "health") {
          return `**Runtime / Debug / Health**\n- Health ok: **${healthObj?.ok === true ? "yes" : "no"}**`;
        }
        return [
          "**Runtime / Debug**",
          `- Status state: \`${asString(statusObj?.state, "unknown")}\``,
          `- Health ok: **${healthObj?.ok === true ? "yes" : "no"}**`,
          `- Models: **${modelsCount}**`,
          `- Heartbeat: \`${asNumber(heartbeatObj?.ts) ?? asString(heartbeatObj?.at, "n/a")}\``,
        ].join("\n");
      }
      if (verb === "logs") {
        const action = parts[1]?.toLowerCase() ?? "";
        if (action === "clear") {
          return "Logs are read-only from chat. Use runtime rotation from GNU(auto) backend instead.";
        }
        const requestedLimit = Number.parseInt(parts[2] ?? "", 10);
        const limit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? requestedLimit : 20;
        const res = await context.client.request("logs.tail", { limit, maxBytes: 24000 });
        const filtered = filterLogs(parseLogEntries(res), parts.slice(1).join(" "));
        return [
          `**Runtime / ${filtered.title}**`,
          `- Lines returned: **${filtered.rows.length}**`,
          ...filtered.rows.slice(0, 15).map(formatLogEntry),
        ].join("\n");
      }
      const [health, status] = await Promise.all([
        context.client.request<HealthSummary>("health", {}).catch(() => null),
        context.client.request("status", {}).catch(() => null),
      ]);
      const statusObj = asObject(status);
      return [
        "**Runtime Operations**",
        `- Health: **${health?.ok ? "ok" : "degraded"}**`,
        `- Gateway state: \`${asString(statusObj?.state, "unknown")}\``,
        "- `/runtime automation`",
        "- `/runtime infrastructure`",
        "- `/runtime ai`",
        "- `/runtime debug`",
        "- `/runtime logs`",
      ].join("\n");
    }
    default:
      return [
        "**GNU(auto) Tools**",
        "- `/connect`",
        "- `/session`",
        "- `/schedule`",
        "- `/assistant`",
        "- `/runtime`",
      ].join("\n");
  }
}
