import express from 'express';
import { config } from './config.ts';
import { ingestRouter } from './routes/ingest.ts';

const app = express();

app.use(express.json({ limit: config.maxPayloadBytes }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/', ingestRouter);

export { app };
