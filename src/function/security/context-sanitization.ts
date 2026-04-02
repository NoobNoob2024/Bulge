import { createHash } from "node:crypto";
import type { AgentMessage } from "@mariozechner/pi-agent-core";
import type { OpenClawConfig } from "../../config/config.js";
import { redactSensitiveText } from "../../logging/redact.js";

const DEFAULT_CONTEXT_MAX_VISIBLE_CHARS = 2400;
const DEFAULT_CONTEXT_MAX_STORED_CHARS = 1200;
const DEFAULT_CONTEXT_KEEP_HEAD_CHARS = 700;
const DEFAULT_CONTEXT_KEEP_TAIL_CHARS = 240;
const DEFAULT_CONTEXT_MAX_MESSAGES = 48;

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const CARD_RE = /\b(?:\d[ -]*?){13,19}\b/g;
const PHONE_RE = /\b(?:\+?\d[\d ()-]{7,}\d)\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const REDACTION_TAG_RE = /\[redacted:[^\]]+\]/g;

export type ContextSanitizationPolicy = {
  enabled: boolean;
  redactMode: "tools";
  maxVisibleChars: number;
  maxStoredChars: number;
  keepHeadChars: number;
  keepTailChars: number;
  maxMessages: number;
};

export type ContextSanitizationResult = {
  text: string;
  redacted: boolean;
  compressed: boolean;
};

function clampPositiveInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function resolveContextSanitizationPolicy(
  config?: OpenClawConfig,
): ContextSanitizationPolicy {
  const ctx = config?.memory?.context;
  return {
    enabled: ctx?.enabled !== false,
    redactMode: "tools",
    maxVisibleChars: clampPositiveInt(ctx?.maxVisibleChars, DEFAULT_CONTEXT_MAX_VISIBLE_CHARS),
    maxStoredChars: clampPositiveInt(ctx?.maxStoredChars, DEFAULT_CONTEXT_MAX_STORED_CHARS),
    keepHeadChars: clampPositiveInt(ctx?.keepHeadChars, DEFAULT_CONTEXT_KEEP_HEAD_CHARS),
    keepTailChars:
      typeof ctx?.keepTailChars === "number" && Number.isFinite(ctx.keepTailChars) && ctx.keepTailChars >= 0
        ? Math.floor(ctx.keepTailChars)
        : DEFAULT_CONTEXT_KEEP_TAIL_CHARS,
    maxMessages: clampPositiveInt(ctx?.maxMessages, DEFAULT_CONTEXT_MAX_MESSAGES),
  };
}

function maskHighPrivacyText(text: string): string {
  return text
    .replace(EMAIL_RE, "[redacted:email]")
    .replace(SSN_RE, "[redacted:ssn]")
    .replace(CARD_RE, "[redacted:financial]")
    .replace(PHONE_RE, "[redacted:phone]");
}

function normalizeCompressionBoundary(
  value: string,
  index: number,
  direction: "backward" | "forward",
): number {
  if (index <= 0 || index >= value.length) {
    return index;
  }
  if (direction === "backward") {
    const lastSpace = value.lastIndexOf(" ", index);
    return lastSpace > 0 ? lastSpace : index;
  }
  const nextSpace = value.indexOf(" ", index);
  return nextSpace > 0 ? nextSpace : index;
}

function compressLongText(
  text: string,
  maxChars: number,
  keepHeadChars: number,
  keepTailChars: number,
): string {
  if (text.length <= maxChars) {
    return text;
  }
  const headEnd = normalizeCompressionBoundary(
    text,
    Math.min(keepHeadChars, text.length),
    "backward",
  );
  const tailStartRaw = Math.max(headEnd, text.length - keepTailChars);
  const tailStart =
    keepTailChars > 0 ? normalizeCompressionBoundary(text, tailStartRaw, "forward") : text.length;
  const head = text.slice(0, headEnd);
  const tail = keepTailChars > 0 ? text.slice(tailStart) : "";
  const omittedChars = Math.max(0, text.length - head.length - tail.length);
  const digest = createHash("sha256").update(text).digest("hex").slice(0, 12);
  const marker = ` [compressed chars=${omittedChars} sha=${digest}] `;
  return `${head}${marker}${tail}`.trim();
}

export function sanitizeAndCompressContextText(params: {
  text: string;
  config?: OpenClawConfig;
  forStorage?: boolean;
}): string {
  return sanitizeAndCompressContextTextDetailed(params).text;
}

export function sanitizeAndCompressContextTextDetailed(params: {
  text: string;
  config?: OpenClawConfig;
  forStorage?: boolean;
}): ContextSanitizationResult {
  if (!params.text) {
    return { text: params.text, redacted: false, compressed: false };
  }
  const policy = resolveContextSanitizationPolicy(params.config);
  if (!policy.enabled) {
    return { text: params.text, redacted: false, compressed: false };
  }
  const normalized = params.text.replace(/\s+/g, " ").trim();
  const redactedText = maskHighPrivacyText(
    redactSensitiveText(normalized, {
      mode: policy.redactMode,
    }),
  );
  const maxChars = params.forStorage ? policy.maxStoredChars : policy.maxVisibleChars;
  const compressedText = compressLongText(
    redactedText,
    maxChars,
    policy.keepHeadChars,
    policy.keepTailChars,
  );
  const redactionTags = Array.from(new Set(redactedText.match(REDACTION_TAG_RE) ?? []));
  if (compressedText === redactedText || redactionTags.length === 0) {
    return {
      text: compressedText,
      redacted: redactedText !== normalized,
      compressed: compressedText !== redactedText,
    };
  }
  const missingTags = redactionTags.filter((tag) => !compressedText.includes(tag));
  if (missingTags.length === 0) {
    return {
      text: compressedText,
      redacted: redactedText !== normalized,
      compressed: compressedText !== redactedText,
    };
  }
  return {
    text: `${missingTags.join(" ")} ${compressedText}`.trim(),
    redacted: true,
    compressed: true,
  };
}

function sanitizeMessageContent(content: unknown, config?: OpenClawConfig): unknown {
  if (typeof content === "string") {
    return sanitizeAndCompressContextText({ text: content, config });
  }
  if (!Array.isArray(content)) {
    return content;
  }
  return content.map((block) => {
    if (!block || typeof block !== "object") {
      return block;
    }
    const record = block as Record<string, unknown>;
    if (record.type !== "text" || typeof record.text !== "string") {
      return block;
    }
    return {
      ...record,
      text: sanitizeAndCompressContextText({ text: record.text, config }),
    };
  });
}

export function sanitizeMessagesForModelContext(params: {
  messages: AgentMessage[];
  config?: OpenClawConfig;
}): AgentMessage[] {
  const policy = resolveContextSanitizationPolicy(params.config);
  if (!policy.enabled) {
    return params.messages;
  }
  const sliced = params.messages.slice(-policy.maxMessages);
  let changed = sliced.length !== params.messages.length;
  const next = sliced.map((message) => {
    if (!message || typeof message !== "object") {
      return message;
    }
    const original = message as unknown as { content?: unknown };
    const sanitizedContent = sanitizeMessageContent(original.content, params.config);
    if (sanitizedContent !== original.content) {
      changed = true;
      return { ...message, content: sanitizedContent };
    }
    return message;
  });
  return changed ? (next as AgentMessage[]) : params.messages;
}
