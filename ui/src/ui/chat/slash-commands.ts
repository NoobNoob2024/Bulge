import type { IconName } from "../icons.ts";

export type SlashCommandCategory =
  | "session"
  | "model"
  | "surface"
  | "function"
  | "expansion"
  | "gnu-auto";

export type SlashCommandDef = {
  name: string;
  description: string;
  args?: string;
  icon?: IconName;
  category?: SlashCommandCategory;
  /** When true, the command is executed client-side via RPC instead of sent to the agent. */
  executeLocal?: boolean;
  /** Fixed argument choices for inline hints. */
  argOptions?: string[];
  /** Keyboard shortcut hint shown in the menu (display only). */
  shortcut?: string;
};

export const SLASH_COMMANDS: SlashCommandDef[] = [
  // ── Session ──
  {
    name: "new",
    description: "Start a new session",
    icon: "plus",
    category: "session",
    executeLocal: true,
  },
  {
    name: "reset",
    description: "Reset current session",
    icon: "refresh",
    category: "session",
    executeLocal: true,
  },
  {
    name: "compact",
    description: "Compact session context",
    icon: "loader",
    category: "session",
    executeLocal: true,
  },
  {
    name: "stop",
    description: "Stop current run",
    icon: "stop",
    category: "session",
    executeLocal: true,
  },
  {
    name: "clear",
    description: "Clear chat history",
    icon: "trash",
    category: "session",
    executeLocal: true,
  },
  {
    name: "focus",
    description: "Toggle focus mode",
    icon: "eye",
    category: "session",
    executeLocal: true,
  },

  // ── Model ──
  {
    name: "model",
    description: "Show or set model",
    args: "<name>",
    icon: "brain",
    category: "model",
    executeLocal: true,
  },
  {
    name: "think",
    description: "Set thinking level",
    args: "<level>",
    icon: "brain",
    category: "model",
    executeLocal: true,
    argOptions: ["off", "low", "medium", "high"],
  },
  {
    name: "verbose",
    description: "Toggle verbose mode",
    args: "<on|off|full>",
    icon: "terminal",
    category: "model",
    executeLocal: true,
    argOptions: ["on", "off", "full"],
  },
  {
    name: "fast",
    description: "Toggle fast mode",
    args: "<status|on|off>",
    icon: "zap",
    category: "model",
    executeLocal: true,
    argOptions: ["status", "on", "off"],
  },

  // ── Tools ──
  {
    name: "help",
    description: "Show available commands",
    icon: "book",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "workspace",
    description: "Show workspace status and usage-facing config",
    args: "[status|config|communications|appearance] ...",
    icon: "barChart",
    category: "function",
    executeLocal: true,
  },
  {
    name: "export",
    description: "Export session to Markdown",
    icon: "download",
    category: "function",
    executeLocal: true,
  },
  {
    name: "usage",
    description: "Show token usage",
    icon: "barChart",
    category: "function",
    executeLocal: true,
  },
  {
    name: "connect",
    description: "Show connect operations for channels, devices, and nodes",
    args: "[channels|devices|nodes] ...",
    icon: "link",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "session",
    description: "Show session inventory",
    args: "[delete <key>|label <key> <label>]",
    icon: "fileText",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "schedule",
    description: "Show scheduled jobs and wake status",
    args: "[run|enable|disable|remove] <job-id>",
    icon: "loader",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "assistant",
    description: "Show assistant runtime and tool catalogs",
    args: "[tools <assistant-id>]",
    icon: "monitor",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "runtime",
    description: "Show runtime operations, infrastructure, debug, and logs",
    args: "[automation|infrastructure|ai|debug|logs] ...",
    icon: "bug",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "connector",
    description: "Show connector catalog and skills operations",
    args: "[skills [enable|disable] <skill-key>]",
    icon: "zap",
    category: "expansion",
    executeLocal: true,
  },
  {
    name: "kill",
    description: "Abort sub-agents",
    args: "<id|all>",
    icon: "x",
    category: "gnu-auto",
    executeLocal: true,
  },
  {
    name: "skill",
    description: "Run a skill",
    args: "<name>",
    icon: "zap",
    category: "expansion",
  },
  {
    name: "steer",
    description: "Steer a sub-agent",
    args: "<id> <msg>",
    icon: "send",
    category: "gnu-auto",
  },
];

const CATEGORY_ORDER: SlashCommandCategory[] = [
  "session",
  "model",
  "surface",
  "function",
  "expansion",
  "gnu-auto",
];

export const CATEGORY_LABELS: Record<SlashCommandCategory, string> = {
  session: "Session",
  model: "Model",
  surface: "Surface",
  function: "Function",
  expansion: "Expansion",
  "gnu-auto": "GNU(auto)",
};

export function getSlashCommandCompletions(filter: string): SlashCommandDef[] {
  const lower = filter.toLowerCase();
  const commands = lower
    ? SLASH_COMMANDS.filter(
        (cmd) => cmd.name.startsWith(lower) || cmd.description.toLowerCase().includes(lower),
      )
    : SLASH_COMMANDS;
  return commands.toSorted((a, b) => {
    const ai = CATEGORY_ORDER.indexOf(a.category ?? "session");
    const bi = CATEGORY_ORDER.indexOf(b.category ?? "session");
    if (ai !== bi) {
      return ai - bi;
    }
    // Exact prefix matches first
    if (lower) {
      const aExact = a.name.startsWith(lower) ? 0 : 1;
      const bExact = b.name.startsWith(lower) ? 0 : 1;
      if (aExact !== bExact) {
        return aExact - bExact;
      }
    }
    return 0;
  });
}

export type ParsedSlashCommand = {
  command: SlashCommandDef;
  args: string;
};

/**
 * Parse a message as a slash command. Returns null if it doesn't match.
 * Supports `/command`, `/command args...`, and `/command: args...`.
 */
export function parseSlashCommand(text: string): ParsedSlashCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) {
    return null;
  }

  const body = trimmed.slice(1);
  const firstSeparator = body.search(/[\s:]/u);
  const name = firstSeparator === -1 ? body : body.slice(0, firstSeparator);
  let remainder = firstSeparator === -1 ? "" : body.slice(firstSeparator).trimStart();
  if (remainder.startsWith(":")) {
    remainder = remainder.slice(1).trimStart();
  }
  const args = remainder.trim();

  if (!name) {
    return null;
  }

  const command = SLASH_COMMANDS.find((cmd) => cmd.name === name.toLowerCase());
  if (!command) {
    return null;
  }

  return { command, args };
}
