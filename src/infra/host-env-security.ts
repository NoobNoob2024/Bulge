/**
 * Host Environment Security
 * 
 * @deprecated This file is a compatibility shim. Import from core/tanther instead.
 */

// Re-export from Core layer
export {
  HOST_DANGEROUS_ENV_KEY_VALUES,
  HOST_DANGEROUS_ENV_KEYS,
  HOST_DANGEROUS_ENV_PREFIXES,
  HOST_DANGEROUS_OVERRIDE_ENV_KEY_VALUES,
  HOST_DANGEROUS_OVERRIDE_ENV_KEYS,
  HOST_DANGEROUS_OVERRIDE_ENV_PREFIXES,
  HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEY_VALUES,
  HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEYS,
  isDangerousHostEnvOverrideVarName,
  isDangerousHostEnvVarName,
  normalizeEnvVarKey,
  sanitizeHostExecEnv,
  sanitizeSystemRunEnvOverrides,
} from "../core/tanther/host-env-security.js";
