import { type ChannelPlugin } from "bulge/plugin-sdk/imessage";
import { type ResolvedIMessageAccount } from "./accounts.js";
import { imessageSetupAdapter } from "./setup-core.js";
import { createIMessagePluginBase, imessageSetupWizard } from "./shared.js";

export const imessageSetupPlugin: ChannelPlugin<ResolvedIMessageAccount> = createIMessagePluginBase(
  {
    setupWizard: imessageSetupWizard,
    setup: imessageSetupAdapter,
  },
);
