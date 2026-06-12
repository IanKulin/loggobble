import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Database from 'better-sqlite3';
import { openDb, createApiKey, revokeApiKey } from '../../src/db.ts';
import { hashApiKey, generateApiKey, apiKeyAuth } from '../../src/auth.ts';

describe('hashApiKey', () => {
  it('produces a 64-char hex string', () => {
    const hash = hashApiKey('test-key');
    assert.equal(hash.length, 64);
    assert.match(hash, /^[0-9a-f]+$/);
  });

  it('is deterministic', () => {
    assert.equal(hashApiKey('same-key'), hashApiKey('same-key'));
  });

  it('different inputs produce different hashes', () => {
    assert.notEqual(hashApiKey('key-a'), hashApiKey('key-b'));
  });
});

describe('generateApiKey', () => {
  it('produces a 64-char hex string', () => {
    const key = generateApiKey();
    assert.equal(key.length, 64);
    assert.match(key, /^[0-9a-f]+$/);
  });

  it('two calls produce different values', () => {
    assert.notEqual(generateApiKey(), generateApiKey());
  });
});

describe('apiKeyAuth middleware', () => {
  let db: Database.Database;

  function makeReqRes(headers: Record<string, string> = {}) {
    const req = { headers } as unknown as IncomingMessage & { headers: Record<string, string> };
    let statusCode = 200;
    const res = {
      statusCode,
      status(code: number) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      json(_body: unknown) {
        return this;
      },
    } as unknown as ServerResponse;
    return { req, res, getStatus: () => statusCode };
  }

  // Initialize in-memory DB before tests
  {
    db = openDb(':memory:');
  }

  it('missing X-API-Key header → 401', (_, done) => {
    const { req, res, getStatus } = makeReqRes();
    const middleware = apiKeyAuth(db);
    middleware(req as never, res as never, () => {
      assert.fail('next() should not be called');
    });
    setImmediate(() => {
      assert.equal(getStatus(), 401);
      done();
    });
  });

  it('empty X-API-Key header → 401', (_, done) => {
    const { req, res, getStatus } = makeReqRes({ 'x-api-key': '   ' });
    const middleware = apiKeyAuth(db);
    middleware(req as never, res as never, () => {
      assert.fail('next() should not be called');
    });
    setImmediate(() => {
      assert.equal(getStatus(), 401);
      done();
    });
  });

  it('unknown key hash → 401', (_, done) => {
    const { req, res, getStatus } = makeReqRes({ 'x-api-key': 'unknown-key-value' });
    const middleware = apiKeyAuth(db);
    middleware(req as never, res as never, () => {
      assert.fail('next() should not be called');
    });
    setImmediate(() => {
      assert.equal(getStatus(), 401);
      done();
    });
  });

  it('revoked key → 401', (_, done) => {
    const key = generateApiKey();
    const row = createApiKey(db, hashApiKey(key), 'revoked-test');
    revokeApiKey(db, row.id);

    const { req, res, getStatus } = makeReqRes({ 'x-api-key': key });
    const middleware = apiKeyAuth(db);
    middleware(req as never, res as never, () => {
      assert.fail('next() should not be called');
    });
    setImmediate(() => {
      assert.equal(getStatus(), 401);
      done();
    });
  });

  it('valid active key → calls next()', (_, done) => {
    const key = generateApiKey();
    createApiKey(db, hashApiKey(key), 'active-test');

    const { req, res } = makeReqRes({ 'x-api-key': key });
    const middleware = apiKeyAuth(db);
    let nextCalled = false;
    middleware(req as never, res as never, () => {
      nextCalled = true;
      done();
    });
    setImmediate(() => {
      assert.ok(nextCalled, 'next() should have been called');
    });
  });
});
