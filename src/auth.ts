import { createHash, randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import type Database from 'better-sqlite3';
import { findApiKey } from './db.ts';

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function generateApiKey(): string {
  return randomBytes(32).toString('hex');
}

export function apiKeyAuth(db: Database.Database): RequestHandler {
  return (req, res, next) => {
    const key = req.headers['x-api-key'];
    if (!key || typeof key !== 'string' || key.trim() === '') {
      res.status(401).json({ error: 'missing api key' });
      return;
    }
    const row = findApiKey(db, hashApiKey(key));
    if (!row) {
      res.status(401).json({ error: 'invalid api key' });
      return;
    }
    if (row.revoked_at !== null) {
      res.status(401).json({ error: 'api key revoked' });
      return;
    }
    next();
  };
}
