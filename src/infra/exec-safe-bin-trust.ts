/**
 * Safe Bin Trust
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  buildTrustedSafeBinDirs,
  getTrustedSafeBinDirs,
  isTrustedSafeBinPath,
  listWritableExplicitTrustedSafeBinDirs,
  normalizeTrustedSafeBinDirs,
  type WritableTrustedSafeBinDir,
} from "../function/tanther/surfaces/safe-bin-trust.js";
