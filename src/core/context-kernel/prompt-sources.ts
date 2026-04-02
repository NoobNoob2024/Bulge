import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { SessionSystemPromptReport } from "../../config/sessions/types.js";
import type { ContextAssemblySourceReceipt } from "./types.js";

export function buildPromptAssemblySources(params: {
  promptChars: number;
  systemPromptChars: number;
  systemPromptReport?: Pick<
    SessionSystemPromptReport,
    "injectedWorkspaceFiles" | "skills" | "tools"
  >;
  extraSystemPrompt?: string;
  imagesCount?: number;
  bootstrapFilesCount?: number;
  contextFilesCount?: number;
  toolsCount?: number;
  clientToolsCount?: number;
  toolCatalog?: AgentTool[];
  reasonPrefix: string;
}): ContextAssemblySourceReceipt[] {
  const report = params.systemPromptReport;
  const injectedRawChars =
    report?.injectedWorkspaceFiles?.reduce((sum, entry) => sum + Math.max(0, entry.rawChars ?? 0), 0) ??
    0;
  const injectedKeptChars =
    report?.injectedWorkspaceFiles?.reduce(
      (sum, entry) => sum + Math.max(0, entry.injectedChars ?? 0),
      0,
    ) ?? 0;
  const injectedKeptItems =
    report?.injectedWorkspaceFiles?.filter((entry) => (entry.injectedChars ?? 0) > 0).length ?? 0;
  const injectedItems = report?.injectedWorkspaceFiles?.length ?? params.contextFilesCount ?? 0;
  const skillsPromptChars = report?.skills?.promptChars ?? 0;
  const skillsItems = report?.skills?.entries?.length ?? 0;
  const toolsItems =
    report?.tools?.entries?.length ?? params.toolCatalog?.length ?? params.toolsCount ?? 0;

  return [
    {
      kind: "user_prompt",
      mode: params.promptChars > 0 ? "full" : "dropped",
      raw: { chars: params.promptChars, items: params.promptChars > 0 ? 1 : 0 },
      kept: { chars: params.promptChars, items: params.promptChars > 0 ? 1 : 0 },
      reason: params.promptChars > 0 ? `${params.reasonPrefix}_prompt_captured` : "no_user_prompt",
    },
    {
      kind: "images",
      mode: (params.imagesCount ?? 0) > 0 ? "full" : "dropped",
      raw: { items: params.imagesCount ?? 0 },
      kept: { items: params.imagesCount ?? 0 },
      reason: (params.imagesCount ?? 0) > 0 ? `${params.reasonPrefix}_images_attached` : "no_images",
    },
    {
      kind: "system_prompt",
      mode: params.systemPromptChars > 0 ? "full" : "dropped",
      raw: { chars: params.systemPromptChars, items: params.systemPromptChars > 0 ? 1 : 0 },
      kept: { chars: params.systemPromptChars, items: params.systemPromptChars > 0 ? 1 : 0 },
      reason:
        params.systemPromptChars > 0 ? `${params.reasonPrefix}_system_prompt_captured` : "no_system_prompt",
    },
    {
      kind: "extra_system_prompt",
      mode: params.extraSystemPrompt?.trim() ? "full" : "dropped",
      raw: {
        chars: params.extraSystemPrompt?.length ?? 0,
        items: params.extraSystemPrompt?.trim() ? 1 : 0,
      },
      kept: {
        chars: params.extraSystemPrompt?.length ?? 0,
        items: params.extraSystemPrompt?.trim() ? 1 : 0,
      },
      reason: params.extraSystemPrompt?.trim()
        ? `${params.reasonPrefix}_extra_system_prompt_captured`
        : "no_extra_system_prompt",
    },
    {
      kind: "skills_prompt",
      mode: skillsPromptChars > 0 ? "full" : "dropped",
      raw: { chars: skillsPromptChars, items: skillsItems },
      kept: { chars: skillsPromptChars, items: skillsItems },
      reason: skillsPromptChars > 0 ? `${params.reasonPrefix}_skills_prompt_captured` : "no_skills_prompt",
    },
    {
      kind: "bootstrap_files",
      mode: (params.bootstrapFilesCount ?? 0) > 0 ? "receipt_only" : "dropped",
      raw: { items: params.bootstrapFilesCount ?? 0 },
      kept: { items: params.bootstrapFilesCount ?? 0 },
      reason:
        (params.bootstrapFilesCount ?? 0) > 0
          ? `${params.reasonPrefix}_bootstrap_injected`
          : "no_bootstrap_files",
    },
    {
      kind: "injected_files",
      mode: injectedKeptChars > 0 ? "receipt_only" : "dropped",
      raw: { chars: injectedRawChars, items: injectedItems },
      kept: { chars: injectedKeptChars, items: injectedKeptItems },
      reason: injectedKeptChars > 0 ? `${params.reasonPrefix}_context_files_injected` : "no_injected_files",
    },
    {
      kind: "tools",
      mode: toolsItems > 0 ? "receipt_only" : "dropped",
      raw: { items: toolsItems },
      kept: { items: toolsItems },
      reason: toolsItems > 0 ? `${params.reasonPrefix}_tool_catalog_attached` : "tools_disabled",
    },
    {
      kind: "client_tools",
      mode: (params.clientToolsCount ?? 0) > 0 ? "receipt_only" : "dropped",
      raw: { items: params.clientToolsCount ?? 0 },
      kept: { items: params.clientToolsCount ?? 0 },
      reason:
        (params.clientToolsCount ?? 0) > 0
          ? `${params.reasonPrefix}_client_tools_available`
          : "no_client_tools",
    },
  ];
}
