import Logger from '@iankulin/logger';
import type { LogRow } from './db.ts';
import { config } from './config.ts';

const logger = new Logger();

interface QueueConfig {
  maxSize: number;
  t1Ratio: number;
  t2Ratio: number;
}

export type EnqueueResult =
  | { status: 'accepted' }
  | { status: 'dropped'; reason: 'level_filtered' }
  | { status: 'full' };

export class LogQueue {
  private items: LogRow[] = [];
  private readonly cfg: QueueConfig;
  private t1Crossed = false;
  private t2Crossed = false;

  constructor(cfg: QueueConfig) {
    this.cfg = cfg;
  }

  enqueue(log: LogRow): EnqueueResult {
    if (this.items.length >= this.cfg.maxSize) {
      return { status: 'full' };
    }

    const ratio = this.items.length / this.cfg.maxSize;

    if (ratio >= this.cfg.t2Ratio) {
      if (!this.t2Crossed) {
        this.t2Crossed = true;
        logger.warn(`Queue at T2 threshold (${Math.round(ratio * 100)}%): dropping debug and info`);
      }
      if (log.level === 'debug' || log.level === 'info') {
        return { status: 'dropped', reason: 'level_filtered' };
      }
    } else if (ratio >= this.cfg.t1Ratio) {
      if (!this.t1Crossed) {
        this.t1Crossed = true;
        logger.warn(`Queue at T1 threshold (${Math.round(ratio * 100)}%): dropping debug`);
      }
      if (log.level === 'debug') {
        return { status: 'dropped', reason: 'level_filtered' };
      }
    } else {
      this.t1Crossed = false;
      this.t2Crossed = false;
    }

    this.items.push(log);
    return { status: 'accepted' };
  }

  dequeue(n: number): LogRow[] {
    return this.items.splice(0, n);
  }

  get size(): number {
    return this.items.length;
  }

  get capacity(): number {
    return this.cfg.maxSize;
  }

  get isEmpty(): boolean {
    return this.items.length === 0;
  }
}

export const queue = new LogQueue({
  maxSize: config.queueMaxSize,
  t1Ratio: config.queueT1Ratio,
  t2Ratio: config.queueT2Ratio,
});
