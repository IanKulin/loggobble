import bcrypt from 'bcryptjs';
import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.ts';
import { config } from '../config.ts';
import { generateApiKey, hashApiKey } from '../auth.ts';
import { createApiKey, listApiKeys, revokeApiKey } from '../db.ts';

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

// Hash admin password once at startup
const adminPasswordHash = await bcrypt.hash(config.adminPassword, 12);

const requireAdmin: RequestHandler = (req, res, next) => {
  if (req.session.isAdmin !== true) {
    res.redirect('/admin/login');
    return;
  }
  next();
};

export const adminRouter = Router();

adminRouter.get('/admin', (_req, res) => {
  res.redirect('/admin/keys');
});

adminRouter.get('/admin/login', (req, res) => {
  if (req.session.isAdmin === true) {
    res.redirect('/admin/keys');
    return;
  }
  res.render('admin/login', { layout: false, error: null });
});

adminRouter.post('/admin/login', loginRateLimit, async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const emailMatch = email === config.adminEmail;
  const passwordMatch =
    typeof password === 'string' && (await bcrypt.compare(password, adminPasswordHash));

  if (!emailMatch || !passwordMatch) {
    res.render('admin/login', { layout: false, error: 'Invalid credentials' });
    return;
  }

  req.session.isAdmin = true;
  res.redirect('/admin/keys');
});

adminRouter.get('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

adminRouter.get('/admin/keys', requireAdmin, (_req, res) => {
  const keys = listApiKeys(db);
  res.render('admin/keys', { keys });
});

adminRouter.post('/admin/keys/create', requireAdmin, (req, res) => {
  const description = ((req.body as { description?: string }).description ?? '').trim();
  if (!description) {
    const keys = listApiKeys(db);
    res.render('admin/keys', { keys, createError: 'Description is required' });
    return;
  }
  const plaintext = generateApiKey();
  const keyRow = createApiKey(db, hashApiKey(plaintext), description);
  res.render('admin/key-created', { key: plaintext, keyRow });
});

adminRouter.post('/admin/keys/:id/revoke', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  revokeApiKey(db, id);
  res.redirect('/admin/keys');
});
