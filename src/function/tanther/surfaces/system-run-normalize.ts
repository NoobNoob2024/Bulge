/**
 * System Run Normalize
 * 
 * Layer 2: Function
 * 
 * Normalization utilities for system run approval.
 * Migrated from infra/system-run-normalize.ts
 */

function mapAllowFromEntries(allowFrom: Array<string | number> | null | undefined): string[] {
  return (allowFrom ?? []).map((entry) => String(entry));
}

export function normalizeNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? mapAllowFromEntries(value) : [];
}
