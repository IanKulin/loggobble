import Database from 'better-sqlite3';
import { config } from './config.ts';

export interface LogRow {
  ingest_id: string;
  timestamp: string;
  received_at: string;
  level: string;
  service: string;
  message: string;
  ip_address: string | null;
  meta: string | null;
}

export interface ApiKeyRow {
  id: number;
  key_hash: string;
  description: string;
  created_at: string;
  revoked_at: string | null;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ingest_id   TEXT    NOT NULL UNIQUE,
    timestamp   TEXT    NOT NULL,
    received_at TEXT    NOT NULL,
    level       TEXT    NOT NULL,
    service     TEXT    NOT NULL,
    message     TEXT    NOT NULL,
    ip_address  TEXT,
    meta        TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp);
  CREATE INDEX IF NOT EXISTS idx_logs_service   ON logs(service);
  CREATE INDEX IF NOT EXISTS idx_logs_level     ON logs(level);

  CREATE TABLE IF NOT EXISTS api_keys (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    key_hash    TEXT    NOT NULL UNIQUE,
    description TEXT    NOT NULL,
    created_at  TEXT    NOT NULL,
    revoked_at  TEXT
  );
`;

export function openDb(path: string): Database.Database {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);
  return db;
}

export function insertLogBatch(db: Database.Database, rows: LogRow[]): void {
  const stmt = db.prepare(`
    INSERT INTO logs (ingest_id, timestamp, received_at, level, service, message, ip_address, meta)
    VALUES (@ingest_id, @timestamp, @received_at, @level, @service, @message, @ip_address, @meta)
  `);
  const insertMany = db.transaction((rows: LogRow[]) => {
    for (const row of rows) stmt.run(row);
  });
  insertMany(rows);
}

export function findApiKey(db: Database.Database, keyHash: string): ApiKeyRow | undefined {
  return db
    .prepare('SELECT * FROM api_keys WHERE key_hash = ?')
    .get(keyHash) as ApiKeyRow | undefined;
}

export function createApiKey(
  db: Database.Database,
  keyHash: string,
  description: string,
): ApiKeyRow {
  const created_at = new Date().toISOString();
  db.prepare(
    'INSERT INTO api_keys (key_hash, description, created_at) VALUES (?, ?, ?)',
  ).run(keyHash, description, created_at);
  return db
    .prepare('SELECT * FROM api_keys WHERE key_hash = ?')
    .get(keyHash) as ApiKeyRow;
}

export function revokeApiKey(db: Database.Database, id: number): void {
  db.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    id,
  );
}

export function listApiKeys(db: Database.Database): ApiKeyRow[] {
  return db.prepare('SELECT * FROM api_keys ORDER BY id ASC').all() as ApiKeyRow[];
}

export const db = openDb(config.dbPath);
