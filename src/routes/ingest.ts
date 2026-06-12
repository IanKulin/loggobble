import { randomUUID } from 'node:crypto';
import Logger from '@iankulin/logger';
import { Router } from 'express';
import { queue } from '../queue.ts';
import { validateLogPayload } from '../validate.ts';

const logger = new Logger();

export const ingestRouter = Router();

ingestRouter.post('/ingest', (req, res) => {
  const result = validateLogPayload(req.body);

  if (!result.ok) {
    logger.warn(`Validation failed: ${result.error}`);
    res.status(400).json({ error: result.error });
    return;
  }

  const { log } = result;
  const row = {
    ingest_id: randomUUID(),
    timestamp: log.timestamp,
    received_at: new Date().toISOString(),
    level: log.level,
    service: log.service,
    message: log.message,
    ip_address: req.ip ?? null,
    meta: log.meta ? JSON.stringify(log.meta) : null,
  };

  const enqueueResult = queue.enqueue(row);

  logger.info(
    `ingest ingest_id=${row.ingest_id} level=${row.level} service=${row.service} status=${enqueueResult.status}`,
  );

  if (enqueueResult.status === 'accepted') {
    res.status(200).json({ ok: true });
  } else if (enqueueResult.status === 'dropped') {
    res.status(202).json({ dropped: true, reason: 'level_filtered', level: row.level });
  } else {
    res.status(503).json({ error: 'queue full' });
  }
});

