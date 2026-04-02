export function buildControlUiEntryUrl(params: {
  httpUrl: string;
  token?: string;
  allowInlineToken?: boolean;
}): string {
  const base = params.httpUrl.trim();
  const token = params.token?.trim() ?? "";
  if (!params.allowInlineToken || !token) {
    return base;
  }
  return `${base}#token=${encodeURIComponent(token)}`;
}
