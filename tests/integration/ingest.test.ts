import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../../src/app.ts';
import { db } from '../../src/db.ts';
import { worker } from '../../src/worker.ts';

let server: http.Server;
let baseUrl: string;

before(async () => {
  db.prepare('DELETE FROM logs').run();
  worker.start();

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await worker.stop(2000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const payload = JSON.stringify(body);
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: payload,
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    timestamp: '2026-06-12T10:00:00Z',
    level: 'info',
    message: 'hello',
    service: 'test-app',
    ...overrides,
  };
}

describe('POST /ingest', () => {
  it('valid payload → 200 { ok: true }; log appears in DB', async () => {
    const res = await post('/ingest', validPayload({ message: 'integration test' }));
    assert.equal(res.status, 200);
    const body = await res.json() as { ok: boolean };
    assert.equal(body.ok, true);

    await new Promise((r) => setTimeout(r, 200));

    const row = db.prepare("SELECT * FROM logs WHERE message = 'integration test'").get();
    assert.ok(row, 'log should be in DB');
  });

  it('missing service → 400', async () => {
    const res = await post('/ingest', { timestamp: '2026-06-12T10:00:00Z', level: 'info', message: 'hi' });
    assert.equal(res.status, 400);
  });

  it('date-only timestamp → 400', async () => {
    const res = await post('/ingest', validPayload({ timestamp: '2026-06-12' }));
    assert.equal(res.status, 400);
  });

  it('meta as array → 400', async () => {
    const res = await post('/ingest', validPayload({ meta: [1, 2, 3] }));
    assert.equal(res.status, 400);
  });

  it('oversized body → 413', async () => {
    const bigPayload = 'x'.repeat(70000);
    const res = await fetch(`${baseUrl}/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload({ message: bigPayload })),
    });
    assert.equal(res.status, 413);
  });

  it('server-attached fields are set correctly', async () => {
    const res = await post('/ingest', validPayload({ service: 'field-check' }));
    assert.equal(res.status, 200);

    await new Promise((r) => setTimeout(r, 200));

    const row = db.prepare("SELECT * FROM logs WHERE service = 'field-check'").get() as {
      ingest_id: string;
      received_at: string;
      ip_address: string | null;
    };
    assert.ok(row, 'row should exist');
    assert.match(row.ingest_id, /^[0-9a-f-]{36}$/, 'ingest_id should be a UUID');
    assert.ok(!Number.isNaN(Date.parse(row.received_at)), 'received_at should be an ISO string');
    assert.notEqual(row.ip_address, undefined, 'ip_address should be set');
  });

  it('meta object → 200; stored as JSON string in DB', async () => {
    const res = await post('/ingest', validPayload({ service: 'meta-check', meta: { user: 42, env: 'prod' } }));
    assert.equal(res.status, 200);

    await new Promise((r) => setTimeout(r, 200));

    const row = db.prepare("SELECT meta FROM logs WHERE service = 'meta-check'").get() as { meta: string };
    assert.ok(row, 'row should exist');
    const parsed = JSON.parse(row.meta);
    assert.deepEqual(parsed, { user: 42, env: 'prod' });
  });
});
