export { registerDaemonCli } from "../../cli/daemon-cli/register.js";
export { addGatewayServiceCommands } from "../../cli/daemon-cli/register-service-commands.js";
export { runDaemonInstall } from "../../cli/daemon-cli/install.js";
export {
  runDaemonRestart,
  runDaemonStart,
  runDaemonStop,
  runDaemonUninstall,
} from "../../cli/daemon-cli/lifecycle.js";
export { runDaemonStatus } from "../../cli/daemon-cli/status.js";
export type {
  DaemonInstallOptions,
  DaemonStatusOptions,
  GatewayRpcOpts,
} from "../../cli/daemon-cli/types.js";
