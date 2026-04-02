const PERSONA_FILE_NAMES = new Set(["agents.md", "soul.md", "identity.md", "user.md"]);
const MAX_PERSONA_SNAPSHOT_CHARS = 1_200;
const MAX_PERSONA_SNAPSHOT_LINES = 12;

function basenameOf(pathValue: string): string {
  const normalized = pathValue.replace(/\\/g, "/");
  const parts = normalized.split("/");
  return (parts[parts.length - 1] ?? normalized).toLowerCase();
}

export function isPersonaContextFile(pathValue: string): boolean {
  return PERSONA_FILE_NAMES.has(basenameOf(pathValue.trim()));
}

export function buildPersonaSnapshot(params: { path: string; content: string }): string {
  const lines = params.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const picked = lines.slice(0, MAX_PERSONA_SNAPSHOT_LINES);
  const joined = picked.join("\n");
  const clipped =
    joined.length > MAX_PERSONA_SNAPSHOT_CHARS
      ? `${joined.slice(0, MAX_PERSONA_SNAPSHOT_CHARS - 1)}…`
      : joined;
  const omitted = Math.max(0, lines.length - picked.length);

  return [
    `[persona snapshot from ${params.path}]`,
    clipped || "[empty persona file]",
    omitted > 0 ? `[${omitted} additional non-empty lines omitted from replay]` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
