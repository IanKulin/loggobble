import http from 'node:http';
import { app } from './app.ts';
import { config } from './config.ts';
import { db } from './db.ts';
import { worker } from './worker.ts';

const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`loggobble listening on port ${config.port}`);
});

worker.start();

async function shutdown() {
  server.close();
  await worker.stop(config.drainTimeoutMs);
  db.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
