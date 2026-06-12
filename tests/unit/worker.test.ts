import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { openDb } from '../../src/db.ts';
import { LogQueue } from '../../src/queue.ts';
import { BatchWorker } from '../../src/worker.ts';
import type { LogRow } from '../../src/db.ts';

function makeRow(overrides: Partial<LogRow> = {}): LogRow {
  return {
    ingest_id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    received_at: new Date().toISOString(),
    level: 'info',
    service: 'test',
    message: 'hello',
    ip_address: null,
    meta: null,
    ...overrides,
  };
}

function makeQueue(maxSize = 100) {
  return new LogQueue({ maxSize, t1Ratio: 0.7, t2Ratio: 0.9 });
}

function makeWorker(q: LogQueue, db: Database.Database, flushIntervalMs = 10000) {
  return new BatchWorker(q, db, { flushIntervalMs, batchSize: 10, drainTimeoutMs: 500 });
}

describe('BatchWorker', () => {
  let db: Database.Database;

  before(() => {
    db = openDb(':memory:');
  });

  beforeEach(() => {
    db.prepare('DELETE FROM logs').run();
  });

  it('flush() writes items to DB and removes them from queue', () => {
    const q = makeQueue();
    q.enqueue(makeRow({ ingest_id: 'a1', message: 'first' }));
    q.enqueue(makeRow({ ingest_id: 'a2', message: 'second' }));

    const w = makeWorker(q, db);
    w.flush();

    assert.equal(q.size, 0);
    const rows = db.prepare('SELECT * FROM logs').all();
    assert.equal(rows.length, 2);
  });

  it('flush() re-flushes immediately when queue has more items than batchSize', () => {
    const q = makeQueue();
    for (let i = 0; i < 15; i++) {
      q.enqueue(makeRow({ ingest_id: `b${i}` }));
    }

    const w = makeWorker(q, db);
    w.flush();

    assert.equal(q.size, 0);
    const rows = db.prepare('SELECT * FROM logs').all();
    assert.equal(rows.length, 15);
  });

  it('flush() reschedules via timeout when queue is empty', async () => {
    const q = makeQueue();
    const w = makeWorker(q, db, 50);
    w.start();

    await new Promise((r) => setTimeout(r, 120));

    // no errors thrown = timer rescheduled cleanly; just verify queue is still empty
    assert.equal(q.size, 0);
    await w.stop(200);
  });

  it('DB error causes error log but items are removed from queue (no retry)', () => {
    const q = makeQueue();
    q.enqueue(makeRow({ ingest_id: 'dup' }));
    q.enqueue(makeRow({ ingest_id: 'dup' })); // duplicate ingest_id will cause UNIQUE violation on second flush

    // Insert first to cause violation on flush
    db.prepare(
      'INSERT INTO logs (ingest_id, timestamp, received_at, level, service, message, ip_address, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      'c1',
      new Date().toISOString(),
      new Date().toISOString(),
      'info',
      'svc',
      'msg',
      null,
      null,
    );

    const q2 = makeQueue();
    q2.enqueue(makeRow({ ingest_id: 'c1' })); // will collide
    const w2 = makeWorker(q2, db);
    w2.flush();

    // Item removed from queue even after DB error
    assert.equal(q2.size, 0);
  });

  it('stop() drains the queue before resolving', async () => {
    const q = makeQueue();
    for (let i = 0; i < 5; i++) {
      q.enqueue(makeRow({ ingest_id: `d${i}` }));
    }

    const w = makeWorker(q, db);
    await w.stop(500);

    assert.equal(q.size, 0);
    const rows = db.prepare('SELECT * FROM logs').all();
    assert.equal(rows.length, 5);
  });

  it('stop() resolves after timeout when queue cannot be drained', async () => {
    // Queue subclass that always reports non-empty so drain loop never exits
    class UndrainableQueue extends LogQueue {
      override get isEmpty() {
        return false;
      }
    }

    const q = new UndrainableQueue({ maxSize: 10, t1Ratio: 0.7, t2Ratio: 0.9 });
    const memDb = openDb(':memory:');
    const w = makeWorker(q, memDb, 10000);

    const start = Date.now();
    await w.stop(150);
    const elapsed = Date.now() - start;

    assert.ok(elapsed >= 100, `expected at least 100ms, got ${elapsed}`);
    memDb.close();
  });
});
