const isTest = process.env.NODE_ENV === 'test';

if (!isTest) {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is required');
  if (!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD is required');
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  dbPath: process.env.DB_PATH ?? 'data/app.db',
  sessionSecret: process.env.SESSION_SECRET ?? '',
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@example.com',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  sessionDbPath: process.env.SESSION_DB_PATH ?? 'data/sessions.db',

  queueMaxSize: Number(process.env.QUEUE_MAX_SIZE ?? 1000),
  queueT1Ratio: Number(process.env.QUEUE_T1_RATIO ?? 0.7),
  queueT2Ratio: Number(process.env.QUEUE_T2_RATIO ?? 0.9),

  flushIntervalMs: Number(process.env.FLUSH_INTERVAL_MS ?? 1000),
  batchSize: Number(process.env.BATCH_SIZE ?? 200),
  drainTimeoutMs: Number(process.env.DRAIN_TIMEOUT_MS ?? 5000),

  maxPayloadBytes: Number(process.env.MAX_PAYLOAD_BYTES ?? 65536),
};
