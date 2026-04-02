/**
 * Batch Processor
 * 
 * Batch operations for automation.
 * Part of Layer 4: GNU Auto (Reusable Automation)
 */

export interface BatchJob<T, R> {
  readonly jobId: string;
  readonly items: T[];
  readonly processor: (item: T) => Promise<R>;
  readonly concurrency: number;
}

export interface BatchResult<R> {
  readonly jobId: string;
  readonly total: number;
  readonly successful: number;
  readonly failed: number;
  readonly results: Array<{ item: number; result?: R; error?: string }>;
}

export interface BatchError {
  readonly item: number;
  readonly error: string;
}

export class BatchProcessor {
  async process<T, R>(job: BatchJob<T, R>): Promise<BatchResult<R>> {
    const results: Array<{ item: number; result?: R; error?: string }> = [];
    let successful = 0;
    let failed = 0;

    // Process in chunks based on concurrency
    for (let i = 0; i < job.items.length; i += job.concurrency) {
      const chunk = job.items.slice(i, i + job.concurrency);
      const chunkPromises = chunk.map(async (item, idx) => {
        const itemIndex = i + idx;
        try {
          const result = await job.processor(item);
          successful++;
          return { item: itemIndex, result };
        } catch (error) {
          failed++;
          return { item: itemIndex, error: String(error) };
        }
      });

      const chunkResults = await Promise.all(chunkPromises);
      results.push(...chunkResults);
    }

    return {
      jobId: job.jobId,
      total: job.items.length,
      successful,
      failed,
      results,
    };
  }
}

export function createBatchProcessor(): BatchProcessor {
  return new BatchProcessor();
}
