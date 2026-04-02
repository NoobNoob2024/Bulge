import type { ConfigFileSnapshot } from "./config.js";
import { redactConfigObject, redactConfigSnapshot } from "./redact-snapshot.js";
import type { ConfigUiHints } from "./schema.hints.js";

export function buildSafeConfigObject<T>(params: {
  includeSecrets: boolean;
  value: T;
  uiHints?: ConfigUiHints;
}): T {
  return params.includeSecrets ? params.value : redactConfigObject(params.value, params.uiHints);
}

export function buildSafeConfigSnapshot(params: {
  includeSecrets?: boolean;
  snapshot: ConfigFileSnapshot;
  uiHints?: ConfigUiHints;
}): ConfigFileSnapshot {
  if (params.includeSecrets) {
    return params.snapshot;
  }
  return redactConfigSnapshot(params.snapshot, params.uiHints);
}
