import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateLogPayload } from '../../src/validate.ts';

const valid = {
  timestamp: '2026-06-12T10:00:00Z',
  level: 'info',
  service: 'test-app',
  message: 'hello world',
};

describe('validateLogPayload', () => {
  it('accepts a valid minimal payload', () => {
    const result = validateLogPayload(valid);
    assert.equal(result.ok, true);
  });

  it('accepts a valid payload with meta object', () => {
    const result = validateLogPayload({ ...valid, meta: { user: 'alice', env: 'prod' } });
    assert.equal(result.ok, true);
    assert.ok(result.ok && result.log.meta);
  });

  it('normalizes timestamp with positive UTC offset to UTC', () => {
    const result = validateLogPayload({ ...valid, timestamp: '2026-06-12T20:00:00+10:00' });
    assert.equal(result.ok, true);
    assert.ok(result.ok && result.log.timestamp === '2026-06-12T10:00:00.000Z');
  });

  it('normalizes timestamp with negative UTC offset to UTC', () => {
    const result = validateLogPayload({ ...valid, timestamp: '2026-06-12T05:00:00-05:00' });
    assert.equal(result.ok, true);
    assert.ok(result.ok && result.log.timestamp === '2026-06-12T10:00:00.000Z');
  });

  it('rejects date-only timestamp "2026-06-12"', () => {
    const result = validateLogPayload({ ...valid, timestamp: '2026-06-12' });
    assert.equal(result.ok, false);
  });

  it('rejects date-only timestamp "20260612"', () => {
    const result = validateLogPayload({ ...valid, timestamp: '20260612' });
    assert.equal(result.ok, false);
  });

  it('rejects invalid string "not-a-date"', () => {
    const result = validateLogPayload({ ...valid, timestamp: 'not-a-date' });
    assert.equal(result.ok, false);
  });

  it('rejects missing timestamp', () => {
    const { timestamp: _, ...rest } = valid;
    const result = validateLogPayload(rest);
    assert.equal(result.ok, false);
  });

  it('rejects missing level', () => {
    const { level: _, ...rest } = valid;
    const result = validateLogPayload(rest);
    assert.equal(result.ok, false);
  });

  it('rejects missing service', () => {
    const { service: _, ...rest } = valid;
    const result = validateLogPayload(rest);
    assert.equal(result.ok, false);
  });

  it('rejects missing message', () => {
    const { message: _, ...rest } = valid;
    const result = validateLogPayload(rest);
    assert.equal(result.ok, false);
  });

  it('rejects level "trace"', () => {
    const result = validateLogPayload({ ...valid, level: 'trace' });
    assert.equal(result.ok, false);
  });

  it('rejects meta as array', () => {
    const result = validateLogPayload({ ...valid, meta: [1, 2, 3] });
    assert.equal(result.ok, false);
  });

  it('rejects meta as string', () => {
    const result = validateLogPayload({ ...valid, meta: 'string' });
    assert.equal(result.ok, false);
  });

  it('rejects meta as null', () => {
    const result = validateLogPayload({ ...valid, meta: null });
    assert.equal(result.ok, false);
  });

  it('rejects meta as number', () => {
    const result = validateLogPayload({ ...valid, meta: 42 });
    assert.equal(result.ok, false);
  });

  it('rejects meta as boolean', () => {
    const result = validateLogPayload({ ...valid, meta: true });
    assert.equal(result.ok, false);
  });

  it('rejects body that is an array', () => {
    const result = validateLogPayload([valid]);
    assert.equal(result.ok, false);
  });

  it('rejects body that is null', () => {
    const result = validateLogPayload(null);
    assert.equal(result.ok, false);
  });
});
