import { offsetSeconds } from './analytics';
import { getDb } from './db';
import { getEnv } from './env';

/* The David Kiernan Designs tab: change requests to David, site health, a monthly report and the care plan.
   The browser only talks to this site (/api/admin/studio/*, behind the admin login). The site key (STUDIO_KEY secret)
   stays on the server and goes to Studio OS server to server. Studio OS only ever gets monthly totals,
   never individual inquiries or anything a visitor typed. */

export const studioConnected = () => {
  const { studioUrl, studioKey } = getEnv();
  return Boolean(studioUrl && studioKey);
};

export async function studio(path: string, init: { method?: string; body?: unknown } = {}) {
  const { studioUrl, studioKey } = getEnv();
  const res = await fetch(`${studioUrl.replace(/\/$/, '')}/api/portal${path}`, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${studioKey}`, 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as Record<string, any> | null;
  return { ok: Boolean(res?.ok && data?.ok), status: res?.status ?? 0, data };
}

const TZ = 'America/New_York';
export const currentMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
export const prevMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 2, 15)).toISOString().slice(0, 7);
};

type Row = Record<string, string | number>;
const SOURCE = "COALESCE(NULLIF(source, ''), NULLIF(referrer, ''), 'direct')";

/* One month of totals from this site's own analytics. Studio OS calls inquiries "bookings" and link clicks "texts",
   the names Dante's site uses, so the same report works for every client. */
async function monthTotals(month: string) {
  const db = await getDb();
  if (!db) return null;
  const off = offsetSeconds();
  const q = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<Row>()).results;
  const inMonth = (col: string) => `strftime('%Y-%m', ${col} / 1000 + ${off}, 'unixepoch') = ?`;
  const [visits, clicks, inquiries, sources, types] = await Promise.all([
    q(`SELECT COUNT(DISTINCT visitor || date(ts / 1000, 'unixepoch')) AS n FROM events WHERE kind = 'view' AND ${inMonth('ts')}`, month),
    q(`SELECT COUNT(*) AS n FROM events WHERE kind = 'click' AND ${inMonth('ts')}`, month),
    q(`SELECT COUNT(*) AS n FROM inquiries WHERE ${inMonth('created_at')}`, month),
    q(`SELECT ${SOURCE} AS source, COUNT(DISTINCT visitor) AS visits FROM events WHERE kind = 'view' AND ${inMonth('ts')} GROUP BY source ORDER BY visits DESC LIMIT 6`, month),
    q(`SELECT type AS service, COUNT(*) AS n FROM inquiries WHERE ${inMonth('created_at')} GROUP BY type ORDER BY n DESC LIMIT 6`, month),
  ]);
  return {
    visits: Number(visits[0]?.n ?? 0),
    texts: Number(clicks[0]?.n ?? 0),
    bookings: Number(inquiries[0]?.n ?? 0),
    sources: sources.map((s) => ({ source: String(s.source), visits: Number(s.visits) })),
    services: types.map((t) => ({ service: String(t.service), n: Number(t.n) })),
  };
}

export async function buildReport(month: string) {
  const cur = await monthTotals(month);
  if (!cur) return { ok: false, error: 'no_database' };
  const prev = await monthTotals(prevMonth(month));
  const totals = { ...cur, prev: { visits: prev?.visits ?? 0, bookings: prev?.bookings ?? 0, texts: prev?.texts ?? 0 } };
  const r = await studio('/report', { method: 'POST', body: { month, totals } });
  return r.ok ? { ok: true, month, totals, summary: r.data?.summary as string } : { ok: false, error: 'studio_unreachable', month, totals };
}
