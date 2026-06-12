export type Level = 'info' | 'warn' | 'error' | 'debug';

export interface ValidatedLog {
  timestamp: string;
  level: Level;
  service: string;
  message: string;
  meta?: Record<string, unknown>;
}

export type ValidationResult =
  | { ok: true; log: ValidatedLog }
  | { ok: false; error: string };

const VALID_LEVELS = new Set<string>(['info', 'warn', 'error', 'debug']);
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T/;

export function validateLogPayload(body: unknown): ValidationResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'body must be a non-null object' };
  }

  const obj = body as Record<string, unknown>;

  const ts = obj['timestamp'];
  if (typeof ts !== 'string' || ts.trim() === '') {
    return { ok: false, error: 'timestamp is required and must be a non-empty string' };
  }
  if (!ISO_DATETIME_RE.test(ts)) {
    return { ok: false, error: 'timestamp must be an ISO-8601 datetime (not date-only)' };
  }
  const parsed = new Date(ts).getTime();
  if (Number.isNaN(parsed)) {
    return { ok: false, error: 'timestamp is not a valid date' };
  }
  const timestamp = new Date(ts).toISOString();

  const level = obj['level'];
  if (typeof level !== 'string' || !VALID_LEVELS.has(level)) {
    return { ok: false, error: `level must be one of: info, warn, error, debug` };
  }

  const service = obj['service'];
  if (typeof service !== 'string' || service.trim() === '') {
    return { ok: false, error: 'service is required and must be a non-empty string' };
  }

  const message = obj['message'];
  if (typeof message !== 'string' || message.trim() === '') {
    return { ok: false, error: 'message is required and must be a non-empty string' };
  }

  const meta = obj['meta'];
  if (meta !== undefined) {
    if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) {
      return { ok: false, error: 'meta must be a plain object if provided' };
    }
  }

  const log: ValidatedLog = {
    timestamp,
    level: level as Level,
    service,
    message,
  };
  if (meta !== undefined) {
    log.meta = meta as Record<string, unknown>;
  }

  return { ok: true, log };
}
