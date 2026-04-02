export const BULGE_CLI_ENV_VAR = "BULGE_CLI";
export const BULGE_CLI_ENV_VALUE = "1";

export function markOpenClawExecEnv<T extends Record<string, string | undefined>>(env: T): T {
  return {
    ...env,
    [BULGE_CLI_ENV_VAR]: BULGE_CLI_ENV_VALUE,
  };
}

export function ensureOpenClawExecMarkerOnProcess(
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  env[BULGE_CLI_ENV_VAR] = BULGE_CLI_ENV_VALUE;
  return env;
}
