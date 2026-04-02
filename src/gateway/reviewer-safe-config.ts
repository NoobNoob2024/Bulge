import { buildSafeConfigObject, buildSafeConfigSnapshot } from "../config/config-safe-output.js";
import type { ConfigFileSnapshot } from "../config/config.js";
import type { ConfigUiHints } from "../config/schema.hints.js";

export function buildReviewerSafeConfigObject<T>(params: {
  includeSecrets: boolean;
  value: T;
  uiHints?: ConfigUiHints;
}): T {
  return buildSafeConfigObject(params);
}

export function buildReviewerSafeConfigSnapshot(params: {
  snapshot: ConfigFileSnapshot;
  uiHints?: ConfigUiHints;
}) {
  return buildSafeConfigSnapshot({ snapshot: params.snapshot, uiHints: params.uiHints });
}
