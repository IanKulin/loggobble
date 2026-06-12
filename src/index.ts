import http from 'node:http';
import { app } from './app.ts';
import { config } from './config.ts';
import { db } from './db.ts';

const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`loggobble listening on port ${config.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
