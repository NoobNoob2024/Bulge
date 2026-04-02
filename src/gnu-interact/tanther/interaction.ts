export type PromptOption = {
  id: string;
  label: string;
};

export type InteractionPrompt = {
  promptId: string;
  type: "CONFIRM" | "MULTI_CHOICE";
  message: string;
  priority: "NORMAL" | "URGENT";
  timeoutSeconds: number;
  options?: PromptOption[];
  cancelledAt?: Date;
  cancelReason?: string;
};

export type InteractionResponse =
  | {
      promptId: string;
      responseType: "CONFIRM";
      confirmed: boolean;
      timestamp: Date;
    }
  | {
      promptId: string;
      responseType: "CHOICE";
      selectedOption: string;
      timestamp: Date;
    };

export type ChannelConfig = {
  channel: "CLI" | "WEB" | "SMS";
  supportsRichText: boolean;
  supportsAttachments: boolean;
  maxMessageLength: number;
};

export class TantherInteractionSurface {
  private prompts = new Map<string, InteractionPrompt>();

  getActivePromptCount(): number {
    return [...this.prompts.values()].filter((prompt) => !prompt.cancelledAt).length;
  }

  createPrompt(prompt: InteractionPrompt): string {
    if (this.prompts.has(prompt.promptId)) {
      throw new Error(`Prompt ${prompt.promptId} already exists`);
    }
    this.prompts.set(prompt.promptId, { ...prompt });
    return prompt.promptId;
  }

  getPrompt(promptId: string): InteractionPrompt | undefined {
    return this.prompts.get(promptId);
  }

  async resolvePrompt(promptId: string, _response: InteractionResponse): Promise<void> {
    this.prompts.delete(promptId);
  }

  cancelPrompt(promptId: string, reason: string): void {
    const prompt = this.prompts.get(promptId);
    if (!prompt) {
      return;
    }
    this.prompts.set(promptId, {
      ...prompt,
      cancelledAt: new Date(),
      cancelReason: reason,
    });
  }

  getPromptsByPriority(priority: InteractionPrompt["priority"]): InteractionPrompt[] {
    return [...this.prompts.values()].filter(
      (prompt) => !prompt.cancelledAt && prompt.priority === priority,
    );
  }
}

export function createTantherInteractionSurface(): TantherInteractionSurface {
  return new TantherInteractionSurface();
}

export function formatPromptForChannel(
  prompt: InteractionPrompt,
  config: ChannelConfig,
): {
  channel: ChannelConfig["channel"];
  content: string;
  richContent?: { promptId: string; options?: PromptOption[] };
} {
  const options =
    prompt.options && prompt.options.length > 0
      ? `\n${prompt.options.map((option) => `- ${option.label}`).join("\n")}`
      : "";
  const raw = `${prompt.message}${options}`;
  const maxLength = config.maxMessageLength;
  const content = raw.length > maxLength ? `${raw.slice(0, Math.max(0, maxLength))}...` : raw;
  return {
    channel: config.channel,
    content,
    richContent: config.supportsRichText ? { promptId: prompt.promptId, options: prompt.options } : undefined,
  };
}

export function validateResponseFormat(
  response: InteractionResponse,
  promptType: InteractionPrompt["type"],
): { valid: true } | { valid: false; error: string } {
  if (promptType === "CONFIRM") {
    return response.responseType === "CONFIRM"
      ? { valid: true }
      : { valid: false, error: "Expected CONFIRM response" };
  }
  if (response.responseType !== "CHOICE") {
    return { valid: false, error: "Expected MULTI_CHOICE response" };
  }
  if (!response.selectedOption) {
    return { valid: false, error: "CHOICE response missing selectedOption" };
  }
  return { valid: true };
}
