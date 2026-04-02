import type { Command } from "commander";
import { formatDocsLink } from "../../terminal/links.js";
import { theme } from "../../terminal/theme.js";
import { formatHelpExamples } from "../../cli/help-format.js";
import { registerNodesCameraCommands } from "../../cli/nodes-cli/register.camera.js";
import { registerNodesCanvasCommands } from "../../cli/nodes-cli/register.canvas.js";
import { registerNodesInvokeCommands } from "../../cli/nodes-cli/register.invoke.js";
import { registerNodesLocationCommands } from "../../cli/nodes-cli/register.location.js";
import { registerNodesNotifyCommand } from "../../cli/nodes-cli/register.notify.js";
import { registerNodesPairingCommands } from "../../cli/nodes-cli/register.pairing.js";
import { registerNodesPushCommand } from "../../cli/nodes-cli/register.push.js";
import { registerNodesScreenCommands } from "../../cli/nodes-cli/register.screen.js";
import { registerNodesStatusCommands } from "../../cli/nodes-cli/register.status.js";

export function registerNodesCommand(program: Command) {
  const nodes = program
    .command("nodes")
    .description("Manage gateway-owned nodes (pairing, status, invoke, and media)")
    .addHelpText(
      "after",
      () =>
        `\n${theme.heading("Examples:")}\n${formatHelpExamples([
          ["bulge nodes status", "List known nodes with live status."],
          ["bulge nodes pairing pending", "Show pending node pairing requests."],
          ['bulge nodes run --node <id> --raw "uname -a"', "Run a shell command on a node."],
          ["bulge nodes camera snap --node <id>", "Capture a photo from a node camera."],
        ])}\n\n${theme.muted("Docs:")} ${formatDocsLink("/cli/nodes", "docs.bulge.ai/cli/nodes")}\n`,
    );

  registerNodesStatusCommands(nodes);
  registerNodesPairingCommands(nodes);
  registerNodesInvokeCommands(nodes);
  registerNodesNotifyCommand(nodes);
  registerNodesPushCommand(nodes);
  registerNodesCanvasCommands(nodes);
  registerNodesCameraCommands(nodes);
  registerNodesScreenCommands(nodes);
  registerNodesLocationCommands(nodes);
}
