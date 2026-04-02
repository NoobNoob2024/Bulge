/**
 * Interactive Workflow
 * 
 * Human-facing interactive workflows.
 * Part of Layer 4: GNU Interact (Human-facing Interaction)
 */

export interface InteractionStep {
  readonly stepId: string;
  readonly type: "prompt" | "confirm" | "select" | "display";
  readonly message: string;
  readonly options?: string[];
  readonly validate?: (input: string) => boolean;
}

export interface UserResponse {
  readonly stepId: string;
  readonly input: string;
  readonly valid: boolean;
}

export interface InteractionResult {
  readonly success: boolean;
  readonly responses: UserResponse[];
  readonly error?: string;
}

export class InteractiveWorkflow {
  private steps: InteractionStep[] = [];

  addStep(step: InteractionStep): void {
    this.steps.push(step);
  }

  async execute(
    promptHandler: (step: InteractionStep) => Promise<string>,
  ): Promise<InteractionResult> {
    const responses: UserResponse[] = [];

    for (const step of this.steps) {
      try {
        const input = await promptHandler(step);
        const valid = step.validate ? step.validate(input) : true;
        
        responses.push({
          stepId: step.stepId,
          input,
          valid,
        });

        if (!valid) {
          return {
            success: false,
            responses,
            error: `Validation failed for step ${step.stepId}`,
          };
        }
      } catch (error) {
        return {
          success: false,
          responses,
          error: String(error),
        };
      }
    }

    return {
      success: true,
      responses,
    };
  }
}

export function createInteractiveWorkflow(): InteractiveWorkflow {
  return new InteractiveWorkflow();
}
