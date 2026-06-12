import http from 'node:http';
import { app, setShuttingDown } from './app.ts';
import { config } from './config.ts';
import { db } from './db.ts';
import { worker } from './worker.ts';

const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`loggobble listening on port ${config.port}`);
});

worker.start();

async function shutdown() {
  setShuttingDown();
  server.close();
  server.closeAllConnections();

  try {
    await worker.stop(config.drainTimeoutMs);
  } catch (err) {
    // worker.stop() already logged the warning + count of unwritten logs
  }

  db.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
