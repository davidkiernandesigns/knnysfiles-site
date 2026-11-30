import { getDb } from './db';

/* A small rate limiter on the database, shared by every Worker instance. The address is hashed before it is stored,
   and rows older than the window are cleared as it goes, so nothing about a visitor is kept. */
const hash = async (text: string) => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`knnys-rate|${text}`)));
  return Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
};

/* Records one hit and says whether this address is now over `max` hits in `windowMs` for this bucket. */
export async function overLimit(bucket: string, ip: string, max: number, windowMs: number) {
  const db = await getDb();
  if (!db) return false;
  const key = await hash(`${bucket}|${ip}`);
  const now = Date.now();
  await db.prepare('DELETE FROM rate_hits WHERE bucket = ? AND ts < ?').bind(bucket, now - windowMs).run();
  const row = await db.prepare('SELECT COUNT(*) AS n FROM rate_hits WHERE bucket = ? AND key = ?').bind(bucket, key).first<{ n: number }>();
  if ((row?.n ?? 0) >= max) return true;
  await db.prepare('INSERT INTO rate_hits (bucket, key, ts) VALUES (?, ?, ?)').bind(bucket, key, now).run();
  return false;
}
