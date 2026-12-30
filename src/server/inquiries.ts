import { cache } from 'react';
import { Bad, findOrAddClient } from './clients';
import { getDb } from './db';

export const statuses = ['new', 'replied', 'booked', 'done', 'lost'] as const;
export type Status = (typeof statuses)[number];

export type Inquiry = {
  id: number; created_at: number; updated_at: number; name: string; email: string; type: string;
  shoot_date: string; location: string; message: string; status: Status; notes: string; source: string;
  client_id: number | null; shoot_day: string | null;
};

export async function addInquiry(i: { name: string; email: string; type: string; date: string; location: string; message: string; source: string; day?: string | null }) {
  const db = await getDb();
  if (!db) return false;
  const now = Date.now();
  const res = await db
    .prepare('INSERT INTO inquiries (created_at, updated_at, name, email, type, shoot_date, location, message, source, shoot_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, now, i.name, i.email, i.type, i.date, i.location, i.message, i.source, i.day ?? null)
    .run();
  // the inquiry is safe by now. if linking it to a client fails, opening the admin tries again
  try {
    const client = await findOrAddClient(i);
    if (client) await db.prepare('UPDATE inquiries SET client_id = ? WHERE id = ?').bind(client, res.meta.last_row_id).run();
  } catch (error) {
    console.error('inquiry saved, but not linked to a client yet', error);
  }
  return true;
}

export const listInquiries = cache(async (): Promise<Inquiry[]> => {
  const db = await getDb();
  if (!db) return [];
  const { results } = await db.prepare('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 2000').all<Inquiry>();
  return results;
});

export async function updateInquiry(id: number, patch: { status?: string; notes?: string }) {
  const db = await getDb();
  if (!db) return false;
  if (patch.status && (await db.prepare('SELECT 1 AS x FROM shoots WHERE inquiry_id = ?').bind(id).first())) throw new Bad('this one is a shoot now. change its stage on the shoot.');
  const status = statuses.includes(patch.status as Status) ? patch.status : null;
  const notes = typeof patch.notes === 'string' ? patch.notes.slice(0, 5000) : null;
  await db
    .prepare('UPDATE inquiries SET status = COALESCE(?, status), notes = COALESCE(?, notes), updated_at = ? WHERE id = ?')
    .bind(status, notes, Date.now(), id)
    .run();
  return true;
}

export async function deleteInquiry(id: number) {
  const db = await getDb();
  if (!db) return;
  if (await db.prepare("SELECT 1 AS x FROM shoots WHERE inquiry_id = ?1 UNION SELECT 1 FROM invoices WHERE json_extract(data, '$.inquiryId') = ?1").bind(id).first()) {
    throw new Bad('this inquiry has a shoot or an invoice, so it stays as part of their history. mark it lost instead.');
  }
  const row = await db.prepare('SELECT client_id FROM inquiries WHERE id = ?').bind(id).first<{ client_id: number | null }>();
  await db.prepare('DELETE FROM inquiries WHERE id = ?').bind(id).run();
  // spam shouldn't leave a client behind: one that only ever had this inquiry, and nothing typed in by hand, goes too
  if (row?.client_id) {
    await db.prepare(`DELETE FROM clients WHERE id = ?1 AND notes = '' AND phone = '' AND address = '' AND follow_up IS NULL AND past = 0
      AND NOT EXISTS (SELECT 1 FROM inquiries WHERE client_id = ?1) AND NOT EXISTS (SELECT 1 FROM shoots WHERE client_id = ?1)
      AND NOT EXISTS (SELECT 1 FROM invoices WHERE client_id = ?1) AND NOT EXISTS (SELECT 1 FROM payments WHERE client_id = ?1)`).bind(row.client_id).run();
  }
}
