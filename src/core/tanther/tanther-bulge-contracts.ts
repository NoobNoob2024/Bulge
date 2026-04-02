/**
 * Compatibility bridge for the Bulge-specific Tanther contracts.
 *
 * The canonical implementation lives in `tanther-openclaw-contracts.ts`.
 * This bridge preserves the boundary contract path required by migration
 * manifests and any remaining imports that still reference the Bulge name.
 */

export * from "./tanther-openclaw-contracts.js";
