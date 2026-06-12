import Database from 'better-sqlite3';
import session from 'express-session';

export class SQLiteSessionStore extends session.Store {
  private db: Database.Database;
  private getRow: (sid: string) => { data: string; expires: number } | undefined;
  private setRow: (sid: string, data: string, expires: number) => void;
  private delRow: (sid: string) => void;

  constructor(dbPath: string) {
    super();
    this.db = new Database(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid     TEXT PRIMARY KEY,
        data    TEXT NOT NULL,
        expires INTEGER NOT NULL
      )
    `);

    const getStmt = this.db.prepare<[string], { data: string; expires: number }>(
      'SELECT data, expires FROM sessions WHERE sid = ?',
    );
    const setStmt = this.db.prepare(
      'INSERT OR REPLACE INTO sessions (sid, data, expires) VALUES (?, ?, ?)',
    );
    const delStmt = this.db.prepare('DELETE FROM sessions WHERE sid = ?');

    this.getRow = (sid) => getStmt.get(sid);
    this.setRow = (sid, data, expires) => setStmt.run(sid, data, expires);
    this.delRow = (sid) => delStmt.run(sid);
  }

  get(sid: string, cb: (err: unknown, session?: session.SessionData | null) => void): void {
    try {
      const row = this.getRow(sid);
      if (!row) return cb(null, null);
      if (Date.now() > row.expires) {
        this.delRow(sid);
        return cb(null, null);
      }
      cb(null, JSON.parse(row.data) as session.SessionData);
    } catch (err) {
      cb(err);
    }
  }

  set(sid: string, sessionData: session.SessionData, cb?: (err?: unknown) => void): void {
    try {
      const expires = sessionData.cookie?.expires
        ? new Date(sessionData.cookie.expires).getTime()
        : Date.now() + 24 * 60 * 60 * 1000;
      this.setRow(sid, JSON.stringify(sessionData), expires);
      cb?.();
    } catch (err) {
      cb?.(err);
    }
  }

  destroy(sid: string, cb?: (err?: unknown) => void): void {
    try {
      this.delRow(sid);
      cb?.();
    } catch (err) {
      cb?.(err);
    }
  }

  close(): void {
    this.db.close();
  }
}
