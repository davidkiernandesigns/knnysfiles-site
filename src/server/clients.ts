import { getDb } from './db';

/* a problem the owner can fix, shown to them as written */
export class Bad extends Error {}

export const text = (max: number) => (v: unknown) => (v == null ? '' : String(v).trim().slice(0, max));
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/* The same person by email, then by phone. Never by name alone: two Marias are two people. */
export async function findClient(who: { email?: string; phone?: string }): Promise<number | null> {
  const db = await getDb();
  if (!db) return null;
  const email = (who.email ?? '').trim().toLowerCase();
  if (email) {
    const hit = await db.prepare('SELECT id FROM clients WHERE lower(email) = ? ORDER BY id LIMIT 1').bind(email).first<{ id: number }>();
    if (hit) return hit.id;
  }
  const phone = digits(who.phone ?? '');
  if (phone.length === 10) {
    const { results } = await db.prepare("SELECT id, phone FROM clients WHERE phone != '' ORDER BY id").all<{ id: number; phone: string }>();
    const hit = results.find((r) => digits(r.phone) === phone);
    if (hit) return hit.id;
  }
  return null;
}

export async function findOrAddClient(who: { name: string; email?: string; phone?: string; address?: string; source?: string }): Promise<number | null> {
  const db = await getDb();
  if (!db) return null;
  const email = text(200)(who.email);
  const phone = text(60)(who.phone);
  const address = text(400)(who.address);
  const found = await findClient(who);
  if (found) {
    // fill in what was missing, never replace what's there
    await db.prepare("UPDATE clients SET email = CASE WHEN email = '' THEN ? ELSE email END, phone = CASE WHEN phone = '' THEN ? ELSE phone END, address = CASE WHEN address = '' THEN ? ELSE address END WHERE id = ?")
      .bind(email, phone, address, found).run();
    return found;
  }
  const name = text(200)(who.name);
  if (!name) return null;
  const now = Date.now();
  // the check and the insert are one statement, so two requests at the same moment can't add the same person twice
  const res = await db.prepare(`INSERT INTO clients (created_at, updated_at, name, email, phone, address, source)
    SELECT ?1, ?1, ?2, ?3, ?4, ?5, ?6 WHERE ?3 = '' OR NOT EXISTS (SELECT 1 FROM clients WHERE lower(email) = lower(?3))`)
    .bind(now, name, email, phone, address, text(200)(who.source)).run();
  return res.meta.changes ? Number(res.meta.last_row_id) : findClient(who);
}
