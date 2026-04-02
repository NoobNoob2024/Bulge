import { findCodeRegions, isInsideCode } from "./code-regions.js";
import { stripReasoningTagsFromText } from "./reasoning-tags.js";

const MEMORY_TAG_RE = /<\s*(\/?)\s*relevant[-_]memories\b[^<>]*>/gi;
const MEMORY_TAG_QUICK_RE = /<\s*\/?\s*relevant[-_]memories\b/i;
const BARE_THINK_PREFIX_RE = /^\s*think\s*\n/i;
const PLAN_LINE_RE =
  /^(?:i should|plan:|key elements:|approach:|steps?:|reasoning:|thinking process:)/i;
const DELIBERATION_LINE_RE =
  /^(?:the previous message was\b|wait\b|runtime model:|default model:|the current message says\b|let'?s respond\b|let me\b|i need to\b|i missed that\b|so the runtime model differs\b|another smoke test received\b|let's respond to the smoke test\b)/i;

function stripBareThinkingPrelude(text: string): string {
  if (!text || !BARE_THINK_PREFIX_RE.test(text)) {
    return text;
  }

  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if (lines.length < 2 || lines[0].trim().toLowerCase() !== "think") {
    return text;
  }

  let cutoff = 1;
  let seenPlanLikeLine = false;
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      cutoff = i + 1;
      continue;
    }

    if (
      PLAN_LINE_RE.test(trimmed) ||
      /^[*-]\s+/.test(trimmed) ||
      /^\d+\.\s+/.test(trimmed) ||
      /^the user\b/i.test(trimmed) ||
      /^since\b/i.test(trimmed) ||
      /^i can ask\b/i.test(trimmed)
    ) {
      seenPlanLikeLine = true;
      cutoff = i + 1;
      continue;
    }

    if (seenPlanLikeLine) {
      return lines.slice(i).join("\n").trimStart();
    }

    return text;
  }

  return seenPlanLikeLine ? "" : text;
}

function stripRelevantMemoriesTags(text: string): string {
  if (!text || !MEMORY_TAG_QUICK_RE.test(text)) {
    return text;
  }
  MEMORY_TAG_RE.lastIndex = 0;

  const codeRegions = findCodeRegions(text);
  let result = "";
  let lastIndex = 0;
  let inMemoryBlock = false;

  for (const match of text.matchAll(MEMORY_TAG_RE)) {
    const idx = match.index ?? 0;
    if (isInsideCode(idx, codeRegions)) {
      continue;
    }

    const isClose = match[1] === "/";
    if (!inMemoryBlock) {
      result += text.slice(lastIndex, idx);
      if (!isClose) {
        inMemoryBlock = true;
      }
    } else if (isClose) {
      inMemoryBlock = false;
    }

    lastIndex = idx + match[0].length;
  }

  if (!inMemoryBlock) {
    result += text.slice(lastIndex);
  }

  return result;
}

function stripLeakedDeliberationPrelude(text: string): string {
  if (!text) {
    return text;
  }

  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let cutoff = 0;
  let matched = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      cutoff = i + 1;
      continue;
    }
    if (PLAN_LINE_RE.test(trimmed) || DELIBERATION_LINE_RE.test(trimmed)) {
      matched += 1;
      cutoff = i + 1;
      continue;
    }
    if (matched >= 2) {
      return lines.slice(i).join("\n").trimStart();
    }
    return text;
  }

  return matched >= 2 ? "" : text;
}

export function stripAssistantInternalScaffolding(text: string): string {
  const withoutReasoning = stripReasoningTagsFromText(text, { mode: "preserve", trim: "start" });
  const withoutPrelude = stripBareThinkingPrelude(withoutReasoning);
  const withoutDeliberation = stripLeakedDeliberationPrelude(withoutPrelude);
  return stripRelevantMemoriesTags(withoutDeliberation).trimStart();
}
