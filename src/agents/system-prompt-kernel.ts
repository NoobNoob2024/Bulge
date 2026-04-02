import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { ThinkLevel } from "../auto-reply/thinking.js";
import type { OpenClawConfig } from "../config/config.js";
import type { MemoryCitationsMode } from "../config/types.memory.js";
import { buildModelAliasLines } from "./model-alias-lines.js";
import { resolveDefaultModelForAgent } from "./model-selection.js";
import type { EmbeddedContextFile } from "./pi-embedded-helpers.js";
import type { EmbeddedSandboxInfo } from "./pi-embedded-runner/types.js";
import type { ReasoningLevel } from "./pi-embedded-runner/utils.js";
import {
  buildSystemPromptParams,
  type RuntimeInfoInput,
  type SystemPromptRuntimeParams,
} from "./system-prompt-params.js";
import { buildAgentSystemPrompt, type PromptMode } from "./system-prompt.js";
import { buildToolSummaryMap } from "./tool-summaries.js";

type ReactionGuidance = {
  level: "minimal" | "extensive";
  channel: string;
};

export type SharedSystemPromptParams = {
  workspaceDir: string;
  config?: OpenClawConfig;
  agentId?: string;
  cwd?: string;
  runtime: Omit<RuntimeInfoInput, "agentId" | "defaultModel"> & {
    defaultModel?: string;
  };
  tools?: AgentTool[];
  defaultThinkLevel?: ThinkLevel;
  reasoningLevel?: ReasoningLevel;
  extraSystemPrompt?: string;
  ownerNumbers?: string[];
  ownerDisplay?: "raw" | "hash";
  ownerDisplaySecret?: string;
  reasoningTagHint?: boolean;
  heartbeatPrompt?: string;
  skillsPrompt?: string;
  docsPath?: string;
  workspaceNotes?: string[];
  ttsHint?: string;
  reactionGuidance?: ReactionGuidance;
  promptMode?: PromptMode;
  acpEnabled?: boolean;
  messageToolHints?: string[];
  sandboxInfo?: EmbeddedSandboxInfo;
  contextFiles?: EmbeddedContextFile[];
  bootstrapTruncationWarningLines?: string[];
  modelAliasLines?: string[];
  memoryCitationsMode?: MemoryCitationsMode;
};

export function resolveSharedSystemPromptRuntime(
  params: Pick<SharedSystemPromptParams, "config" | "agentId" | "workspaceDir" | "cwd" | "runtime">,
): SystemPromptRuntimeParams {
  const defaultModel =
    params.runtime.defaultModel?.trim() ||
    (() => {
      const resolved = resolveDefaultModelForAgent({
        cfg: params.config ?? {},
        agentId: params.agentId,
      });
      return `${resolved.provider}/${resolved.model}`;
    })();
  return buildSystemPromptParams({
    config: params.config,
    agentId: params.agentId,
    workspaceDir: params.workspaceDir,
    cwd: params.cwd,
    runtime: {
      ...params.runtime,
      defaultModel,
    },
  });
}

export function buildSharedSystemPrompt(params: SharedSystemPromptParams): string {
  const { runtimeInfo, userTimezone, userTime, userTimeFormat } = resolveSharedSystemPromptRuntime(
    params,
  );
  const tools = params.tools ?? [];
  return buildAgentSystemPrompt({
    workspaceDir: params.workspaceDir,
    defaultThinkLevel: params.defaultThinkLevel,
    reasoningLevel: params.reasoningLevel,
    extraSystemPrompt: params.extraSystemPrompt,
    ownerNumbers: params.ownerNumbers,
    ownerDisplay: params.ownerDisplay,
    ownerDisplaySecret: params.ownerDisplaySecret,
    reasoningTagHint: params.reasoningTagHint,
    heartbeatPrompt: params.heartbeatPrompt,
    skillsPrompt: params.skillsPrompt,
    docsPath: params.docsPath,
    ttsHint: params.ttsHint,
    workspaceNotes: params.workspaceNotes,
    reactionGuidance: params.reactionGuidance,
    promptMode: params.promptMode,
    acpEnabled: params.acpEnabled,
    runtimeInfo,
    messageToolHints: params.messageToolHints,
    sandboxInfo: params.sandboxInfo,
    toolNames: tools.map((tool) => tool.name),
    toolSummaries: buildToolSummaryMap(tools),
    modelAliasLines: params.modelAliasLines ?? buildModelAliasLines(params.config),
    userTimezone,
    userTime,
    userTimeFormat,
    contextFiles: params.contextFiles,
    bootstrapTruncationWarningLines: params.bootstrapTruncationWarningLines,
    memoryCitationsMode: params.memoryCitationsMode,
  });
}
