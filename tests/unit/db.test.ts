import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
  openDb,
  insertLogBatch,
  findApiKey,
  createApiKey,
  revokeApiKey,
  listApiKeys,
  type LogRow,
} from '../../src/db.ts';

function makeLogRow(overrides: Partial<LogRow> = {}): LogRow {
  return {
    ingest_id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    received_at: new Date().toISOString(),
    level: 'info',
    service: 'test-service',
    message: 'test message',
    ip_address: null,
    meta: null,
    ...overrides,
  };
}

describe('db', () => {
  let db: Database.Database;

  before(() => {
    db = openDb(':memory:');
  });

  describe('openDb', () => {
    it('creates logs table', () => {
      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='logs'")
        .get();
      assert.ok(row, 'logs table should exist');
    });

    it('creates api_keys table', () => {
      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='api_keys'")
        .get();
      assert.ok(row, 'api_keys table should exist');
    });

    it('creates idx_logs_timestamp index', () => {
      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_logs_timestamp'")
        .get();
      assert.ok(row, 'idx_logs_timestamp should exist');
    });

    it('creates idx_logs_service index', () => {
      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_logs_service'")
        .get();
      assert.ok(row, 'idx_logs_service should exist');
    });

    it('creates idx_logs_level index', () => {
      const row = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_logs_level'")
        .get();
      assert.ok(row, 'idx_logs_level should exist');
    });
  });

  describe('insertLogBatch', () => {
    it('inserts multiple rows and makes them retrievable', () => {
      const rows = [
        makeLogRow({ ingest_id: 'batch-1', service: 'svc-a' }),
        makeLogRow({ ingest_id: 'batch-2', service: 'svc-b' }),
        makeLogRow({ ingest_id: 'batch-3', service: 'svc-c' }),
      ];
      insertLogBatch(db, rows);
      for (const row of rows) {
        const found = db.prepare('SELECT * FROM logs WHERE ingest_id = ?').get(row.ingest_id);
        assert.ok(found, `row ${row.ingest_id} should be retrievable`);
      }
    });
  });

  describe('findApiKey', () => {
    it('returns undefined for unknown hash', () => {
      const result = findApiKey(db, 'unknown-hash-xyz');
      assert.equal(result, undefined);
    });

    it('returns the correct row for a known hash', () => {
      const row = createApiKey(db, 'known-hash-abc', 'test key');
      const found = findApiKey(db, 'known-hash-abc');
      assert.ok(found);
      assert.equal(found.key_hash, 'known-hash-abc');
      assert.equal(found.id, row.id);
    });
  });

  describe('createApiKey', () => {
    it('inserts and returns row with created_at set and revoked_at null', () => {
      const row = createApiKey(db, 'create-test-hash', 'create test');
      assert.ok(row.id > 0);
      assert.equal(row.key_hash, 'create-test-hash');
      assert.equal(row.description, 'create test');
      assert.ok(row.created_at, 'created_at should be set');
      assert.equal(row.revoked_at, null);
    });
  });

  describe('revokeApiKey', () => {
    it('sets revoked_at to a non-null ISO string', () => {
      const row = createApiKey(db, 'revoke-test-hash', 'revoke test');
      assert.equal(row.revoked_at, null);
      revokeApiKey(db, row.id);
      const updated = findApiKey(db, 'revoke-test-hash');
      assert.ok(updated);
      assert.ok(updated.revoked_at, 'revoked_at should be set');
      assert.doesNotThrow(() => new Date(updated.revoked_at!));
    });
  });

  describe('listApiKeys', () => {
    it('returns all keys in insertion order', () => {
      const before = listApiKeys(db).length;
      createApiKey(db, 'list-hash-1', 'list key 1');
      createApiKey(db, 'list-hash-2', 'list key 2');
      const keys = listApiKeys(db);
      assert.equal(keys.length, before + 2);
      const descriptions = keys.map((k) => k.description);
      const idx1 = descriptions.lastIndexOf('list key 1');
      const idx2 = descriptions.lastIndexOf('list key 2');
      assert.ok(idx1 < idx2, 'list key 1 should come before list key 2');
    });
  });
});
