/**
 * Task Scheduler
 * 
 * Scheduled task management for automation.
 * Part of Layer 4: GNU Auto (Reusable Automation)
 */

export interface TaskSchedule {
  readonly type: "once" | "interval" | "cron";
  readonly value: string;
  readonly timezone?: string;
}

export interface ScheduledTask {
  readonly taskId: string;
  readonly name: string;
  readonly schedule: TaskSchedule;
  readonly handler: () => Promise<void>;
  readonly enabled: boolean;
}

export interface TaskExecution {
  readonly executionId: string;
  readonly taskId: string;
  readonly startedAt: Date;
  readonly completedAt?: Date;
  readonly success?: boolean;
  readonly error?: string;
}

export class TaskScheduler {
  private tasks: Map<string, ScheduledTask> = new Map();
  private executions: Map<string, TaskExecution> = new Map();
  private intervals: Map<string, ReturnType<typeof setInterval>> = new Map();

  schedule(task: ScheduledTask): void {
    this.tasks.set(task.taskId, task);
    
    if (task.enabled) {
      this.start(task.taskId);
    }
  }

  start(taskId: string): boolean {
    const task = this.tasks.get(taskId);
    if (!task || !task.enabled) {return false;}

    if (task.schedule.type === "interval") {
      const interval = parseInt(task.schedule.value, 10);
      const handle = setInterval(() => this.execute(taskId), interval);
      this.intervals.set(taskId, handle);
    }

    return true;
  }

  stop(taskId: string): boolean {
    const handle = this.intervals.get(taskId);
    if (handle) {
      clearInterval(handle);
      this.intervals.delete(taskId);
      return true;
    }
    return false;
  }

  async execute(taskId: string): Promise<TaskExecution> {
    const task = this.tasks.get(taskId);
    if (!task) {
      return {
        executionId: `exec-${Date.now()}`,
        taskId,
        startedAt: new Date(),
        success: false,
        error: "Task not found",
      };
    }

    const execution: TaskExecution = {
      executionId: `exec-${Date.now()}`,
      taskId,
      startedAt: new Date(),
    };

    try {
      await task.handler();
      const completedExecution: TaskExecution = {
        ...execution,
        success: true,
        completedAt: new Date(),
      };
      this.executions.set(completedExecution.executionId, completedExecution);
      return completedExecution;
    } catch (error) {
      const failedExecution: TaskExecution = {
        ...execution,
        success: false,
        error: String(error),
        completedAt: new Date(),
      };
      this.executions.set(failedExecution.executionId, failedExecution);
      return failedExecution;
    }
  }

  unschedule(taskId: string): boolean {
    this.stop(taskId);
    return this.tasks.delete(taskId);
  }
}

export function createTaskScheduler(): TaskScheduler {
  return new TaskScheduler();
}
