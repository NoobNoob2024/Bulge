import type { GatewayBrowserClient } from "../../gateway.ts";

export type ConstitutionToolLayer = "function" | "expansion" | "gnu-auto";

export type ToolCommandArea =
  | "workspace"
  | "connector"
  | "connect"
  | "session"
  | "schedule"
  | "assistant"
  | "runtime";

export type ToolCommandDescriptor = {
  area: ToolCommandArea;
  label: string;
  layer: ConstitutionToolLayer;
  command: string;
  description: string;
  surface: "chat" | "usage" | "connect" | "connector";
  companionCommand?: string;
};

export type ToolCommandContext = {
  client: GatewayBrowserClient;
  sessionKey: string;
  commandName: string;
  args: string;
};

export type ToolCommandHandler = (context: ToolCommandContext) => Promise<string>;
