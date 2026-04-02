/**
 * Safe Bin Policy
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  SAFE_BIN_PROFILE_FIXTURES,
  SAFE_BIN_PROFILES,
  buildLongFlagPrefixMap,
  collectKnownLongFlags,
  normalizeSafeBinProfileFixtures,
  renderSafeBinDeniedFlagsDocBullets,
  resolveSafeBinDeniedFlags,
  resolveSafeBinProfiles,
  type SafeBinProfile,
  type SafeBinProfileFixture,
  type SafeBinProfileFixtures,
} from "../function/tanther/surfaces/safe-bin-policy-profiles.js";

export { validateSafeBinArgv } from "../function/tanther/surfaces/safe-bin-policy-validator.js";
