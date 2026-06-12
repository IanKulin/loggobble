import Logger from '@iankulin/logger';
import type Database from 'better-sqlite3';
import { config } from './config.ts';
import { insertLogBatch } from './db.ts';
import { db } from './db.ts';
import { queue } from './queue.ts';
import type { LogQueue } from './queue.ts';

const logger = new Logger();

interface WorkerConfig {
  flushIntervalMs: number;
  batchSize: number;
  drainTimeoutMs: number;
}

class BatchWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly q: LogQueue;
  private readonly database: Database.Database;
  private readonly cfg: WorkerConfig;

  constructor(q: LogQueue, database: Database.Database, cfg: WorkerConfig) {
    this.q = q;
    this.database = database;
    this.cfg = cfg;
  }

  start(): void {
    this.running = true;
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (!this.running) return;
    this.timer = setTimeout(() => this.flush(), this.cfg.flushIntervalMs);
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    const batch = this.q.dequeue(this.cfg.batchSize);

    if (batch.length > 0) {
      try {
        insertLogBatch(this.database, batch);
        logger.info(`Flushed ${batch.length} log(s); ${this.q.size} remaining in queue`);
      } catch (err) {
        logger.error(`Failed to flush ${batch.length} log(s): ${err}; logs lost`);
      }

      if (!this.q.isEmpty) {
        this.flush();
        return;
      }
    }

    this.scheduleFlush();
  }

  stop(timeoutMs: number): Promise<void> {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    return new Promise((resolve) => {
      const deadline = Date.now() + timeoutMs;

      const drain = () => {
        if (this.q.isEmpty) {
          resolve();
          return;
        }

        this.flush();

        if (this.q.isEmpty) {
          resolve();
          return;
        }

        if (Date.now() >= deadline) {
          logger.warn(`Drain timeout: ${this.q.size} log(s) not written to DB`);
          resolve();
          return;
        }

        setTimeout(drain, 50);
      };

      drain();
    });
  }
}

export const worker = new BatchWorker(queue, db, {
  flushIntervalMs: config.flushIntervalMs,
  batchSize: config.batchSize,
  drainTimeoutMs: config.drainTimeoutMs,
});

export { BatchWorker };
