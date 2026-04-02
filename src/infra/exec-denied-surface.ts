/**
 * Infra compatibility bridge for exec denied surface helpers.
 *
 * The authoritative implementation moved into the Tanther function layer.
 * Keep this path alive for infra-era callers and fail-closed boundary checks.
 */

export * from "../function/tanther/surfaces/exec-denied-surface.js";
