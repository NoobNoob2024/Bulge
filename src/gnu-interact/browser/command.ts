import type { Command } from "commander";
import { danger } from "../../globals.js";
import { defaultRuntime } from "../../runtime.js";
import { formatDocsLink } from "../../terminal/links.js";
import { theme } from "../../terminal/theme.js";
import { registerBrowserActionInputCommands } from "../../cli/browser-cli-actions-input/register.js";
import { registerBrowserActionObserveCommands } from "../../cli/browser-cli-actions-observe.js";
import { registerBrowserDebugCommands } from "../../cli/browser-cli-debug.js";
import { browserActionExamples, browserCoreExamples } from "../../cli/browser-cli-examples.js";
import { registerBrowserInspectCommands } from "../../cli/browser-cli-inspect.js";
import { registerBrowserManageCommands } from "../../cli/browser-cli-manage.js";
import type { BrowserParentOpts } from "../../cli/browser-cli-shared.js";
import { registerBrowserStateCommands } from "../../cli/browser-cli-state.js";
import { formatCliCommand } from "../../cli/command-format.js";
import { addGatewayClientOptions } from "../../cli/gateway-rpc.js";
import { formatHelpExamples } from "../../cli/help-format.js";

export function registerBrowserCli(program: Command) {
  const browser = program
    .command("browser")
    .description("Manage OpenClaw's dedicated browser (Chrome/Chromium)")
    .option("--browser-profile <name>", "Browser profile name (default from config)")
    .option("--json", "Output machine-readable JSON", false)
    .addHelpText(
      "after",
      () =>
        `\n${theme.heading("Examples:")}\n${formatHelpExamples(
          [...browserCoreExamples, ...browserActionExamples].map((cmd) => [cmd, ""]),
          true,
        )}\n\n${theme.muted("Docs:")} ${formatDocsLink(
          "/cli/browser",
          "docs.bulge.ai/cli/browser",
        )}\n`,
    )
    .action(() => {
      browser.outputHelp();
      defaultRuntime.error(
        danger(`Missing subcommand. Try: "${formatCliCommand("bulge browser status")}"`),
      );
      defaultRuntime.exit(1);
    });

  addGatewayClientOptions(browser);

  const parentOpts = (cmd: Command) => cmd.parent?.opts?.() as BrowserParentOpts;

  registerBrowserManageCommands(browser, parentOpts);
  registerBrowserInspectCommands(browser, parentOpts);
  registerBrowserActionInputCommands(browser, parentOpts);
  registerBrowserActionObserveCommands(browser, parentOpts);
  registerBrowserDebugCommands(browser, parentOpts);
  registerBrowserStateCommands(browser, parentOpts);
}
