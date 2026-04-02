/**
 * Tanther GNU Auto Layer
 * 
 * Layer 4: Reusable Automation
 * 
 * This layer provides:
 * - Automated workflow execution
 * - Scheduled task management
 * - Batch operations
 * - Maintenance automation
 * 
 * Architecture:
 * - Can import: expansion, function, core
 * - Cannot be imported by: core, function, expansion
 * - User-facing: automation scripts, cron jobs
 */

// ============================================================================
// Automation Workflows
// ============================================================================

export {
  WorkflowEngine,
  createWorkflowEngine,
  type Workflow,
  type WorkflowStep,
  type WorkflowContext,
  type WorkflowResult,
} from "./automation/workflow-engine.js";

// ============================================================================
// Scheduled Tasks
// ============================================================================

export {
  TaskScheduler,
  createTaskScheduler,
  type ScheduledTask,
  type TaskSchedule,
  type TaskExecution,
} from "./automation/task-scheduler.js";

// ============================================================================
// Batch Operations
// ============================================================================

export {
  BatchProcessor,
  createBatchProcessor,
  type BatchJob,
  type BatchResult,
  type BatchError,
} from "./automation/batch-processor.js";

// ============================================================================
// Maintenance
// ============================================================================

export {
  MaintenanceRunner,
  createMaintenanceRunner,
  type MaintenanceTask,
  type MaintenanceResult,
} from "./automation/maintenance-runner.js";

// ============================================================================
// Version
// ============================================================================

export const TANTHER_GNU_AUTO_VERSION = "1.0.0";
