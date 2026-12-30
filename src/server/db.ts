import { getEnv } from './env';
import type { D1 } from './types';

const schema = [
  'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS projects (slug TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL, cover TEXT NOT NULL, description TEXT NOT NULL, photos TEXT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    name TEXT NOT NULL, email TEXT NOT NULL, type TEXT NOT NULL, shoot_date TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',
    notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX IF NOT EXISTS inquiries_created ON inquiries(created_at)',
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, path TEXT NOT NULL,
    visitor TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', medium TEXT NOT NULL DEFAULT '',
    campaign TEXT NOT NULL DEFAULT '', referrer TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX IF NOT EXISTS events_ts ON events(ts)',
  'CREATE TABLE IF NOT EXISTS media (key TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, ts INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS rate_hits (bucket TEXT NOT NULL, key TEXT NOT NULL, ts INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS rate_hits_lookup ON rate_hits(bucket, key, ts)',
  `CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
    data TEXT NOT NULL, total_cents INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS invoices_created ON invoices(created_at)',
  /* the crm (src/server/crm.ts). dates are yyyy-mm-dd, money is cents */
  `CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '', follow_up TEXT, past INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS shoots (
    id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, client_id INTEGER, inquiry_id INTEGER UNIQUE,
    title TEXT NOT NULL, type TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'booked', shoot_date TEXT, delivery_date TEXT,
    location TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, steps TEXT NOT NULL DEFAULT '[]', notes TEXT NOT NULL DEFAULT '')`,
  /* by_status: written by marking an invoice paid, so changing it back takes the same money out again */
  `CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'in', amount INTEGER NOT NULL,
    client_id INTEGER, shoot_id INTEGER, invoice_id INTEGER, note TEXT NOT NULL DEFAULT '', by_status INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS payments_invoice ON payments(invoice_id)',
  `CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, title TEXT NOT NULL, type TEXT NOT NULL DEFAULT '', due TEXT, done_at INTEGER)`,
  /* the site content as it was before the last save, for "undo last save" */
  'CREATE TABLE IF NOT EXISTS content_previous (id INTEGER PRIMARY KEY CHECK (id = 1), saved_at INTEGER NOT NULL, content TEXT NOT NULL)',
];

/* columns added to tables that already exist on the live site. only ever added: the version before this one ignores them */
const added: [table: string, column: string, type: string][] = [
  ['inquiries', 'client_id', 'INTEGER'],
  ['inquiries', 'shoot_day', 'TEXT'],
  ['invoices', 'client_id', 'INTEGER'],
  ['invoices', 'shoot_id', 'INTEGER'],
];

async function prepare(DB: D1) {
  await DB.batch(schema.map((sql) => DB.prepare(sql)));
  const have = new Set<string>();
  for (const table of new Set(added.map(([t]) => t))) {
    const { results } = await DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    results.forEach((c) => have.add(`${table}.${c.name}`));
  }
  for (const [table, column, type] of added) {
    if (have.has(`${table}.${column}`)) continue;
    await DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run().catch((error) => {
      // two workers starting at once can both try: the second finds it already there
      if (!/duplicate column/i.test(String(error))) throw error;
    });
  }
}

/* The tables create themselves the first time a cold Worker touches the database, so there is no migration step to forget. */
const ready = new WeakMap<object, Promise<void>>();

export async function getDb(): Promise<D1 | null> {
  const { DB } = getEnv();
  if (!DB) return null;
  let promise = ready.get(DB);
  if (!promise) {
    promise = prepare(DB);
    ready.set(DB, promise);
    promise.catch(() => ready.delete(DB));
  }
  await promise;
  return DB;
}
