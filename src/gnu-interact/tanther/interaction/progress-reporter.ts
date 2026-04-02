/**
 * Progress Reporter
 * 
 * Progress reporting for long-running operations.
 * Part of Layer 4: GNU Interact (Human-facing Interaction)
 */

export interface ProgressState {
  readonly operation: string;
  readonly current: number;
  readonly total: number;
  readonly status: "pending" | "running" | "completed" | "failed";
  readonly message?: string;
}

export interface ProgressUpdate {
  readonly timestamp: Date;
  readonly state: ProgressState;
}

type ProgressListener = (update: ProgressUpdate) => void;

export class ProgressReporter {
  private listeners: ProgressListener[] = [];
  private history: ProgressUpdate[] = [];

  subscribe(listener: ProgressListener): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  report(state: ProgressState): void {
    const update: ProgressUpdate = {
      timestamp: new Date(),
      state,
    };
    
    this.history.push(update);
    
    for (const listener of this.listeners) {
      try {
        listener(update);
      } catch {
        // Ignore listener errors
      }
    }
  }

  formatProgressBar(state: ProgressState, width: number = 40): string {
    const percent = state.total > 0 ? (state.current / state.total) * 100 : 0;
    const filled = Math.round((percent / 100) * width);
    const empty = width - filled;
    
    const bar = "█".repeat(filled) + "░".repeat(empty);
    const percentStr = percent.toFixed(1).padStart(5);
    
    return `${state.operation}: [${bar}] ${percentStr}% (${state.current}/${state.total})`;
  }

  getHistory(): readonly ProgressUpdate[] {
    return Object.freeze([...this.history]);
  }
}

export function createProgressReporter(): ProgressReporter {
  return new ProgressReporter();
}
