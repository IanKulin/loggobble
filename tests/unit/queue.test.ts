import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { LogQueue } from '../../src/queue.ts';
import type { LogRow } from '../../src/db.ts';

function makeRow(level: string, id = 'id'): LogRow {
  return {
    ingest_id: id,
    timestamp: '2026-06-12T10:00:00.000Z',
    received_at: '2026-06-12T10:00:00.000Z',
    level,
    service: 'test',
    message: 'test message',
    ip_address: null,
    meta: null,
  };
}

describe('LogQueue', () => {
  let queue: LogQueue;

  beforeEach(() => {
    queue = new LogQueue({ maxSize: 10, t1Ratio: 0.7, t2Ratio: 0.9 });
  });

  it('accepts all levels when empty (ratio 0)', () => {
    for (const level of ['debug', 'info', 'warn', 'error']) {
      assert.deepEqual(queue.enqueue(makeRow(level, level)), { status: 'accepted' });
    }
  });

  it('drops debug at exactly T1, accepts info/warn/error', () => {
    // fill to 7/10 = 0.7 = t1Ratio (pre-enqueue size must be >= t1 threshold)
    for (let i = 0; i < 7; i++) {
      queue.enqueue(makeRow('warn', `w${i}`));
    }
    assert.equal(queue.size, 7);

    assert.deepEqual(queue.enqueue(makeRow('debug')), {
      status: 'dropped',
      reason: 'level_filtered',
    });
    assert.deepEqual(queue.enqueue(makeRow('info')), { status: 'accepted' });
    assert.deepEqual(queue.enqueue(makeRow('warn')), { status: 'accepted' });
    assert.deepEqual(queue.enqueue(makeRow('error')), { status: 'accepted' });
  });

  it('drops debug and info at exactly T2, accepts warn/error', () => {
    // fill to 9/10 = 0.9 = t2Ratio
    for (let i = 0; i < 9; i++) {
      queue.enqueue(makeRow('warn', `w${i}`));
    }
    assert.equal(queue.size, 9);

    assert.deepEqual(queue.enqueue(makeRow('debug')), {
      status: 'dropped',
      reason: 'level_filtered',
    });
    assert.deepEqual(queue.enqueue(makeRow('info')), {
      status: 'dropped',
      reason: 'level_filtered',
    });
    assert.deepEqual(queue.enqueue(makeRow('warn')), { status: 'accepted' });
  });

  it('returns full for all levels when queue is at maxSize', () => {
    for (let i = 0; i < 10; i++) {
      queue.enqueue(makeRow('warn', `w${i}`));
    }
    assert.equal(queue.size, 10);

    for (const level of ['debug', 'info', 'warn', 'error']) {
      assert.deepEqual(queue.enqueue(makeRow(level)), { status: 'full' });
    }
  });

  it('dequeues items in FIFO order', () => {
    queue.enqueue(makeRow('info', 'a'));
    queue.enqueue(makeRow('warn', 'b'));
    queue.enqueue(makeRow('error', 'c'));

    const items = queue.dequeue(3);
    assert.equal(items[0].ingest_id, 'a');
    assert.equal(items[1].ingest_id, 'b');
    assert.equal(items[2].ingest_id, 'c');
  });

  it('dequeue(n) where n > size returns only what is available', () => {
    queue.enqueue(makeRow('info', 'a'));
    queue.enqueue(makeRow('info', 'b'));

    const items = queue.dequeue(100);
    assert.equal(items.length, 2);
  });

  it('size and isEmpty update correctly after enqueue and dequeue', () => {
    assert.equal(queue.isEmpty, true);
    assert.equal(queue.size, 0);

    queue.enqueue(makeRow('info', 'a'));
    assert.equal(queue.isEmpty, false);
    assert.equal(queue.size, 1);

    queue.dequeue(1);
    assert.equal(queue.isEmpty, true);
    assert.equal(queue.size, 0);
  });

  it('capacity equals constructor maxSize', () => {
    assert.equal(queue.capacity, 10);
  });
});
