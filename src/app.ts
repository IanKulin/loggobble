import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { config } from './config.ts';
import { db } from './db.ts';
import { apiKeyAuth } from './auth.ts';
import { SQLiteSessionStore } from './session-store.ts';
import { ingestRouter } from './routes/ingest.ts';
import { adminRouter } from './routes/admin.ts';

declare module 'express-session' {
  interface SessionData {
    isAdmin: boolean;
  }
}

const app = express();

let isShuttingDown = false;

export function setShuttingDown(): void {
  isShuttingDown = true;
}

app.use((req, res, next) => {
  if (isShuttingDown) {
    res.status(503).json({ error: 'service shutting down' });
    return;
  }
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'"],
        formAction: ["'self'"],
      },
    },
  }),
);
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', 'src/views');

app.use(
  session({
    store: new SQLiteSessionStore(config.sessionDbPath),
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax' },
  }),
);

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: config.maxPayloadBytes }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use(adminRouter);
app.use('/', apiKeyAuth(db), ingestRouter);

export { app };
