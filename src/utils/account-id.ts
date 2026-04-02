import { normalizeOptionalAccountId } from "../core/routing/account-id.js";

export function normalizeAccountId(value?: string): string | undefined {
  return normalizeOptionalAccountId(value);
}
