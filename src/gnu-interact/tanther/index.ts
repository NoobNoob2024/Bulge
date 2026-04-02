/**
 * Tanther GNU Interact Layer
 * 
 * Layer 4: Human-facing Interaction
 * 
 * This layer provides:
 * - Interactive command-line interface
 * - Human approval workflows
 * - Prompt and confirmation dialogs
 * - Progress reporting
 * 
 * Architecture:
 * - Can import: gnu-auto, expansion, function, core
 * - Cannot be imported by: any other layer
 * - User-facing: CLI, interactive prompts, notifications
 */

// ============================================================================
// Interactive Workflows
// ============================================================================

export {
  InteractiveWorkflow,
  createInteractiveWorkflow,
  type InteractionStep,
  type InteractionResult,
  type UserResponse,
} from "./interaction/interactive-workflow.js";

// ============================================================================
// Approval UI
// ============================================================================

export {
  ApprovalUI,
  createApprovalUI,
  type ApprovalPrompt,
  type ApprovalDisplay,
  type ApprovalResponse,
} from "./interaction/approval-ui.js";

// ============================================================================
// Progress Reporting
// ============================================================================

export {
  ProgressReporter,
  createProgressReporter,
  type ProgressState,
  type ProgressUpdate,
} from "./interaction/progress-reporter.js";

// ============================================================================
// CLI Commands
// ============================================================================

export {
  CLICommandRegistry,
  createCLICommandRegistry,
  type CLICommand,
  type CLICommandContext,
  type CLICommandResult,
} from "./interaction/cli-commands.js";

// ============================================================================
// Version
// ============================================================================

export const TANTHER_GNU_INTERACT_VERSION = "1.0.0";
