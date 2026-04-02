/**
 * Maintenance Runner
 * 
 * Maintenance automation tasks.
 * Part of Layer 4: GNU Auto (Reusable Automation)
 */

export interface MaintenanceTask {
  readonly taskId: string;
  readonly name: string;
  readonly description: string;
  readonly handler: () => Promise<void>;
  readonly schedule: string;
}

export interface MaintenanceResult {
  readonly taskId: string;
  readonly executedAt: Date;
  readonly success: boolean;
  readonly duration: number;
  readonly error?: string;
}

export class MaintenanceRunner {
  private tasks: Map<string, MaintenanceTask> = new Map();
  private history: Map<string, MaintenanceResult[]> = new Map();

  register(task: MaintenanceTask): void {
    this.tasks.set(task.taskId, task);
    this.history.set(task.taskId, []);
  }

  async run(taskId: string): Promise<MaintenanceResult> {
    const task = this.tasks.get(taskId);
    if (!task) {
      return {
        taskId,
        executedAt: new Date(),
        success: false,
        duration: 0,
        error: "Task not found",
      };
    }

    const start = Date.now();
    try {
      await task.handler();
      const result: MaintenanceResult = {
        taskId,
        executedAt: new Date(),
        success: true,
        duration: Date.now() - start,
      };
      this.addToHistory(result);
      return result;
    } catch (error) {
      const result: MaintenanceResult = {
        taskId,
        executedAt: new Date(),
        success: false,
        duration: Date.now() - start,
        error: String(error),
      };
      this.addToHistory(result);
      return result;
    }
  }

  async runAll(): Promise<MaintenanceResult[]> {
    const results: MaintenanceResult[] = [];
    for (const taskId of this.tasks.keys()) {
      results.push(await this.run(taskId));
    }
    return results;
  }

  getHistory(taskId: string): MaintenanceResult[] {
    return this.history.get(taskId) ?? [];
  }

  private addToHistory(result: MaintenanceResult): void {
    const history = this.history.get(result.taskId) ?? [];
    history.push(result);
    this.history.set(result.taskId, history);
  }
}

export function createMaintenanceRunner(): MaintenanceRunner {
  return new MaintenanceRunner();
}
