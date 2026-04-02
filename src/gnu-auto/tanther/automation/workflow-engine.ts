/**
 * Workflow Engine
 * 
 * Automated workflow execution for reusable automation.
 * Part of Layer 4: GNU Auto (Reusable Automation)
 */

import {
  type Command,
  type CommandStep,
  CommandState,
} from "../../../core/tanther/common-space.js";

// ============================================================================
// Types
// ============================================================================

export interface Workflow {
  readonly workflowId: string;
  readonly name: string;
  readonly description: string;
  readonly steps: WorkflowStep[];
  readonly onError: "stop" | "continue" | "rollback";
}

export interface WorkflowStep {
  readonly stepId: string;
  readonly name: string;
  readonly type: "command" | "approval" | "notification" | "delay";
  readonly config: Record<string, unknown>;
  readonly dependsOn: string[];
  readonly timeout: number;
}

export interface WorkflowContext {
  readonly workflowId: string;
  readonly executionId: string;
  readonly startedAt: Date;
  readonly variables: Map<string, unknown>;
}

export interface WorkflowResult {
  readonly success: boolean;
  readonly executionId: string;
  readonly completedAt: Date;
  readonly stepResults: StepResult[];
  readonly error?: string;
}

interface StepResult {
  readonly stepId: string;
  readonly success: boolean;
  readonly startedAt: Date;
  readonly completedAt: Date;
  readonly output?: unknown;
  readonly error?: string;
}

// ============================================================================
// Workflow Engine
// ============================================================================

export class WorkflowEngine {
  private workflows: Map<string, Workflow> = new Map();
  private executions: Map<string, WorkflowResult> = new Map();

  /**
   * Register a workflow definition.
   */
  registerWorkflow(workflow: Workflow): void {
    this.workflows.set(workflow.workflowId, workflow);
  }

  /**
   * Execute a workflow.
   */
  async execute(
    workflowId: string,
    variables: Record<string, unknown> = {},
  ): Promise<WorkflowResult> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      return {
        success: false,
        executionId: `exec-${Date.now()}`,
        completedAt: new Date(),
        stepResults: [],
        error: `Workflow ${workflowId} not found`,
      };
    }

    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const context: WorkflowContext = {
      workflowId,
      executionId,
      startedAt: new Date(),
      variables: new Map(Object.entries(variables)),
    };

    const stepResults: StepResult[] = [];
    const executedSteps = new Set<string>();

    try {
      // Topological sort of steps
      const sortedSteps = this.topologicalSort(workflow.steps);

      for (const step of sortedSteps) {
        // Check dependencies
        const depsSatisfied = step.dependsOn.every((depId) => {
          const depResult = stepResults.find((r) => r.stepId === depId);
          return depResult?.success === true;
        });

        if (!depsSatisfied) {
          const result: StepResult = {
            stepId: step.stepId,
            success: false,
            startedAt: new Date(),
            completedAt: new Date(),
            error: "Dependencies not satisfied",
          };
          stepResults.push(result);

          if (workflow.onError === "stop") {
            break;
          }
          continue;
        }

        // Execute step
        const startedAt = new Date();
        try {
          const output = await this.executeStep(step, context);
          stepResults.push({
            stepId: step.stepId,
            success: true,
            startedAt,
            completedAt: new Date(),
            output,
          });
        } catch (error) {
          const result: StepResult = {
            stepId: step.stepId,
            success: false,
            startedAt,
            completedAt: new Date(),
            error: String(error),
          };
          stepResults.push(result);

          if (workflow.onError === "stop") {
            break;
          }
        }
      }

      const success = stepResults.every((r) => r.success);
      const result: WorkflowResult = {
        success,
        executionId,
        completedAt: new Date(),
        stepResults,
        error: success ? undefined : "Some steps failed",
      };

      this.executions.set(executionId, result);
      return result;
    } catch (error) {
      const result: WorkflowResult = {
        success: false,
        executionId,
        completedAt: new Date(),
        stepResults,
        error: String(error),
      };
      this.executions.set(executionId, result);
      return result;
    }
  }

  /**
   * Get execution result.
   */
  getExecution(executionId: string): WorkflowResult | null {
    return this.executions.get(executionId) ?? null;
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private async executeStep(
    step: WorkflowStep,
    context: WorkflowContext,
  ): Promise<unknown> {
    switch (step.type) {
      case "delay":
        const delay = step.config.duration as number;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return { delayed: delay };

      case "command":
        // Integration point with Core layer
        return { executed: step.config.command };

      case "notification":
        return { notified: step.config.message };

      case "approval":
        // Integration point with GNU Interact layer
        return { approvalRequired: step.config.approvalId };

      default:
        throw new Error(`Unknown step type: ${step.type}`);
    }
  }

  private topologicalSort(steps: WorkflowStep[]): WorkflowStep[] {
    const visited = new Set<string>();
    const result: WorkflowStep[] = [];
    const stepMap = new Map(steps.map((s) => [s.stepId, s]));

    const visit = (step: WorkflowStep) => {
      if (visited.has(step.stepId)) {return;}
      visited.add(step.stepId);

      for (const depId of step.dependsOn) {
        const dep = stepMap.get(depId);
        if (dep) {visit(dep);}
      }

      result.push(step);
    };

    for (const step of steps) {
      visit(step);
    }

    return result;
  }
}

export function createWorkflowEngine(): WorkflowEngine {
  return new WorkflowEngine();
}
