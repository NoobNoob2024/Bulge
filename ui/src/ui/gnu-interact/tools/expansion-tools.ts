import type { ConnectorCatalogResult, SkillStatusReport } from "../../types.ts";
import { splitArgs } from "./shared.ts";
import type { ToolCommandContext } from "./tool-types.ts";

export async function executeExpansionTool(context: ToolCommandContext): Promise<string> {
  const parts = splitArgs(context.args);
  const scope = parts[0]?.toLowerCase() ?? "catalog";
  switch (context.commandName) {
    case "connector": {
      if (scope === "skills") {
        const verb = parts[1]?.toLowerCase() ?? "";
        const skillKey = parts[2];
        if (verb === "enable" || verb === "disable") {
          if (!skillKey) {
            return `Usage: \`/connector skills ${verb} <skill-key>\``;
          }
          await context.client.request("skills.update", { skillKey, enabled: verb === "enable" });
          return `**Skill Updated**\n- \`${skillKey}\` ${verb}d.`;
        }
        const report = await context.client.request<SkillStatusReport | undefined>(
          "skills.status",
          {},
        );
        const skills = report?.skills ?? [];
        return [
          "**Connector / Skills**",
          `- Installed skills: **${skills.length}**`,
          ...skills.slice(0, 12).map((skill) => {
            const missing = [...(skill.missing?.bins ?? []), ...(skill.missing?.env ?? [])].filter(
              Boolean,
            );
            return `- \`${skill.skillKey}\` — ${skill.name}${missing.length ? ` · missing: ${missing.join(", ")}` : ""}`;
          }),
        ].join("\n");
      }
      const report = await context.client.request<ConnectorCatalogResult>("connector.catalog", {
        agentId: "main",
      });
      const sections = report?.sections ?? [];
      return [
        "**Connector Catalog**",
        `- Sections: **${sections.length}**`,
        ...sections.map((section) => `- \`${section.id}\` — ${section.entries.length} entries`),
        "- Live attachment state belongs to `/connect`.",
      ].join("\n");
    }
    default:
      return "**Expansion Tools**\n- `/connector`";
  }
}
