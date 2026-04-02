export type TaskConstraint =
  | {
      type: "TIME_WINDOW";
      startTime: Date;
      endTime: Date;
    }
  | {
      type: "RESOURCE_LIMIT";
      maxMemoryMb?: number;
      maxCpuPercent?: number;
    };

export type AutomationTask = {
  taskId: string;
  name: string;
  type: "ONESHOT" | "RECURRING";
  intervalMs?: number;
  constraints: TaskConstraint[];
  handler: () => Promise<void> | void;
};

export type AutomationSchedule = {
  scheduleId: string;
  taskId: string;
  nextRunAt: Date;
  recurring: boolean;
};

export class TantherAutomationEngine {
  private tasks = new Map<string, AutomationTask>();
  private schedules: AutomationSchedule[] = [];
  private state: "IDLE" | "RUNNING" = "IDLE";

  getState(): "IDLE" | "RUNNING" {
    return this.state;
  }

  addTask(task: AutomationTask): void {
    if (this.tasks.has(task.taskId)) {
      throw new Error(`Task ${task.taskId} already exists`);
    }
    this.tasks.set(task.taskId, task);
  }

  removeTask(taskId: string): boolean {
    this.schedules = this.schedules.filter((schedule) => schedule.taskId !== taskId);
    return this.tasks.delete(taskId);
  }

  getPendingTasks(): AutomationTask[] {
    return [...this.tasks.values()];
  }

  start(): void {
    this.state = "RUNNING";
    this.schedules = [...this.tasks.values()].map((task) => ({
      scheduleId: `sched-${task.taskId}`,
      taskId: task.taskId,
      nextRunAt: new Date(
        Date.now() + (task.type === "RECURRING" ? Math.max(0, task.intervalMs ?? 0) : 0),
      ),
      recurring: task.type === "RECURRING",
    }));
  }

  stop(): void {
    this.state = "IDLE";
    this.schedules = [];
  }

  getSchedules(): AutomationSchedule[] {
    return [...this.schedules];
  }
}

export function createTantherAutomationEngine(): TantherAutomationEngine {
  return new TantherAutomationEngine();
}

export function resolveAutomationSchedule(schedule: AutomationSchedule): {
  runnable: boolean;
  delayMs: number;
} {
  const delayMs = schedule.nextRunAt.getTime() - Date.now();
  return {
    runnable: delayMs <= 0,
    delayMs: Math.max(0, delayMs),
  };
}

export function validateTaskConstraints(
  constraints: TaskConstraint[],
  _context: { taskId: string },
): { ok: true } | { ok: false; error: string } {
  const now = Date.now();
  for (const constraint of constraints) {
    if (constraint.type === "TIME_WINDOW") {
      const start = constraint.startTime.getTime();
      const end = constraint.endTime.getTime();
      if (now < start || now > end) {
        return { ok: false, error: "task execution outside time window" };
      }
    }
  }
  return { ok: true };
}
