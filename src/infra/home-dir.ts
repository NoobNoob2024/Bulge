/**
 * Home Directory Utilities
 * 
 * @deprecated This file is a compatibility shim. Import from core/tanther instead.
 */

// Re-export from Core layer
export {
  resolveEffectiveHomeDir,
  resolveRequiredHomeDir,
  expandHomePrefix,
  resolveHomeRelativePath,
} from "../core/tanther/home-dir.js";
