import { executeExpansionTool } from "./expansion-tools.ts";
import { executeFunctionTool } from "./function-tools.ts";
import { executeGnuAutoTool } from "./gnu-auto-tools.ts";
import type {
  ConstitutionToolLayer,
  ToolCommandContext,
  ToolCommandDescriptor,
} from "./tool-types.ts";

export const CONSTITUTIONAL_TOOLS: readonly ToolCommandDescriptor[] = [
  {
    area: "workspace",
    label: "Workspace Tool",
    layer: "function",
    command: "/workspace",
    description: "Workspace status and usage-facing configuration.",
    surface: "usage",
  },
  {
    area: "connector",
    label: "Connector Tool",
    layer: "expansion",
    command: "/connector",
    description: "Connector catalog, installability, and skills operations.",
    surface: "connector",
    companionCommand: "/connect",
  },
  {
    area: "connect",
    label: "Connect Tool",
    layer: "gnu-auto",
    command: "/connect",
    description: "Connected channels, devices, and node pairing actions.",
    surface: "connect",
    companionCommand: "/connector",
  },
  {
    area: "session",
    label: "Session Tool",
    layer: "gnu-auto",
    command: "/session",
    description: "Chat session inventory and maintenance actions.",
    surface: "chat",
  },
  {
    area: "schedule",
    label: "Schedule Tool",
    layer: "gnu-auto",
    command: "/schedule",
    description: "Scheduled jobs and wake orchestration.",
    surface: "chat",
  },
  {
    area: "assistant",
    label: "Assistant Tool",
    layer: "gnu-auto",
    command: "/assistant",
    description: "Assistant runtime inventory and tool catalogs.",
    surface: "chat",
  },
  {
    area: "runtime",
    label: "Runtime Tool",
    layer: "gnu-auto",
    command: "/runtime",
    description: "Automation, infrastructure, AI, debug, and logs.",
    surface: "chat",
  },
] as const;

function resolveToolLayer(commandName: string): ConstitutionToolLayer | null {
  const tool = CONSTITUTIONAL_TOOLS.find((entry) => entry.command === `/${commandName}`);
  return tool?.layer ?? null;
}

export function resolveConstitutionalTool(commandName: string): ToolCommandDescriptor | null {
  return CONSTITUTIONAL_TOOLS.find((entry) => entry.command === `/${commandName}`) ?? null;
}

export function formatConstitutionalToolFailure(commandName: string, err: unknown): string {
  const tool = resolveConstitutionalTool(commandName);
  const title = tool ? `${tool.label} Failed` : "Constitution Tool Failed";
  const lines = [
    `**${title}**`,
    `- Command: \`/${commandName}\``,
    `- Surface: \`${tool?.surface ?? "chat"}\``,
    `- Reason: ${String(err)}`,
  ];
  if (tool?.companionCommand) {
    lines.push(`- Related surface: \`${tool.companionCommand}\``);
  }
  lines.push("- Retry after confirming gateway connection and required runtime state.");
  return lines.join("\n");
}

export async function executeConstitutionalTool(
  contextOrClient: ToolCommandContext["client"] | ToolCommandContext,
  sessionKey?: string,
  commandName?: string,
  args = "",
): Promise<string> {
  const context: ToolCommandContext =
    typeof contextOrClient === "object" && "commandName" in contextOrClient
      ? contextOrClient
      : {
          client: contextOrClient,
          sessionKey: sessionKey ?? "main",
          commandName: commandName ?? "workspace",
          args,
        };
  switch (resolveToolLayer(context.commandName)) {
    case "function":
      return await executeFunctionTool(context);
    case "expansion":
      return await executeExpansionTool(context);
    case "gnu-auto":
      return await executeGnuAutoTool(context);
    default:
      return [
        "**Constitution Tool Catalog**",
        ...CONSTITUTIONAL_TOOLS.map(
          (tool) =>
            `- ${tool.command} — ${tool.label} (${tool.layer} → ${tool.surface}${tool.companionCommand ? ` · with ${tool.companionCommand}` : ""})`,
        ),
      ].join("\n");
  }
}
