import { cache } from 'react';
import { dollars, todayHere } from '@/content/crm';
import { Bad, findOrAddClient } from './clients';
import { getDb } from './db';

/* Invoices the owner makes in /admin, stored in the database. Each invoice is one row: the number, status and total sit in their own columns for the list,
   and everything else is one JSON document. */

import { cleanInvoice, cleanSettings, defaultSettings, invoiceStatuses, totals, type Invoice, type InvoiceSettings, type InvoiceStatus } from '@/content/invoice';

export { cleanInvoice, cleanSettings, defaultSettings, invoiceStatuses, totals };
export type { Invoice, InvoiceSettings, InvoiceStatus };

/* ---------- storage ---------- */
type Row = { client_id: number | null; shoot_id: number | null; id: number; number: string; status: InvoiceStatus; data: string; total_cents: number; created_at: number; updated_at: number };

const fromRow = (r: Row): Invoice => {
  let data: Partial<Invoice> = {};
  try { data = JSON.parse(r.data); } catch { /* keep the columns at least */ }
  return { ...(data as Invoice), id: r.id, number: r.number, status: r.status, clientId: r.client_id ?? null, shootId: r.shoot_id ?? null };
};

export async function getInvoiceSettings(name: string, email: string): Promise<InvoiceSettings> {
  const fallback = defaultSettings(name, email);
  const db = await getDb();
  const row = await db?.prepare("SELECT value FROM settings WHERE key = 'invoice'").first<{ value: string }>();
  if (!row) return fallback;
  try { return cleanSettings(JSON.parse(row.value), fallback); } catch { return fallback; }
}

export async function saveInvoiceSettings(s: InvoiceSettings) {
  const db = await getDb();
  if (!db) throw new Error('the database is not connected');
  await db.prepare("INSERT INTO settings (key, value) VALUES ('invoice', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(s)).run();
}

export type InvoiceListItem = {
  id: number; number: string; status: InvoiceStatus; client: string; issueDate: string; dueDate: string; total: number; balance: number;
  clientId: number | null; shootId: number | null; inquiryId: number | null;
};

const sums = (inv: Partial<Invoice>) => totals({ items: inv.items ?? [], discount: inv.discount ?? 0, discountPercent: inv.discountPercent ?? 0, taxRate: inv.taxRate ?? 0, paid: inv.paid ?? 0 });

export const listInvoices = cache(async (): Promise<InvoiceListItem[]> => {
  const db = await getDb();
  if (!db) return [];
  const { results } = await db.prepare('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 2000').all<Row>();
  return results.map((r) => {
    const inv = fromRow(r);
    const t = sums(inv);
    return {
      id: r.id, number: r.number, status: r.status, client: inv.client?.name ?? '', issueDate: inv.issueDate, dueDate: inv.dueDate, total: t.total, balance: t.balance,
      clientId: r.client_id, shootId: r.shoot_id, inquiryId: inv.inquiryId ?? null,
    };
  });
});

export async function getInvoice(id: number): Promise<Invoice | null> {
  const db = await getDb();
  const row = await db?.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first<Row>();
  return row ? fromRow(row) : null;
}

/* the next number in the owner's sequence for this year, e.g. INV-2026-007 */
async function nextNumber(prefix: string, year: string) {
  const db = await getDb();
  const like = `${prefix}-${year}-%`;
  const rows = (await db!.prepare('SELECT number FROM invoices WHERE number LIKE ?').bind(like).all<{ number: string }>()).results;
  const max = rows.reduce((m, r) => Math.max(m, Number(r.number.split('-').pop()) || 0), 0);
  return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
}

export async function saveInvoice(input: Invoice, settings: InvoiceSettings, payment: { date?: string; note?: string } = {}): Promise<Invoice> {
  const db = await getDb();
  if (!db) throw new Error('the database is not connected');
  const now = Date.now();
  const before = input.id ? await getInvoice(input.id) : null;
  const inv = { ...input };

  if (inv.shootId && !(await db.prepare('SELECT 1 AS ok FROM shoots WHERE id = ?').bind(inv.shootId).first())) inv.shootId = null;
  if (inv.clientId && !(await db.prepare('SELECT 1 AS ok FROM clients WHERE id = ?').bind(inv.clientId).first())) inv.clientId = null;
  if (!inv.clientId && inv.shootId) inv.clientId = (await db.prepare('SELECT client_id FROM shoots WHERE id = ?').bind(inv.shootId).first<{ client_id: number | null }>())?.client_id ?? null;
  if (!inv.clientId && inv.client.name.trim() && inv.status !== 'void') inv.clientId = await findOrAddClient(inv.client);

  // back from paid to sent, draft or void: the money that "mark paid" recorded comes out again, deposits stay
  if (before?.status === 'paid' && inv.status !== 'paid' && inv.paid === before.paid) {
    const auto = await db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE invoice_id = ? AND by_status = 1').bind(inv.id).first<{ n: number }>();
    await db.prepare('DELETE FROM payments WHERE invoice_id = ? AND by_status = 1').bind(inv.id).run();
    inv.paid = Math.max(0, before.paid - (auto?.n ?? 0));
  }
  // a paid invoice whose total went up owes money again
  if (inv.status === 'paid' && sums(inv).balance > 0) inv.status = 'sent';

  const number = inv.number || (await nextNumber(settings.prefix, inv.issueDate.slice(0, 4)));
  const write = async () => {
    const { id: _id, number: _n, status: _s, clientId: _c, shootId: _h, ...data } = inv;
    const total = sums(inv).total;
    if (inv.id) {
      await db.prepare('UPDATE invoices SET number = ?, status = ?, data = ?, total_cents = ?, client_id = ?, shoot_id = ?, updated_at = ? WHERE id = ?')
        .bind(number, inv.status, JSON.stringify(data), total, inv.clientId ?? null, inv.shootId ?? null, now, inv.id).run();
    } else {
      const res = await db.prepare('INSERT INTO invoices (number, status, data, total_cents, client_id, shoot_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(number, inv.status, JSON.stringify(data), total, inv.clientId ?? null, inv.shootId ?? null, now, now).run();
      inv.id = Number(res.meta.last_row_id);
    }
  };
  await write();
  const paid = await recordPaid(inv, { ...payment, byStatus: inv.status === 'paid' && before?.status !== 'paid' && !payment.date });
  if (paid !== inv.paid) { inv.paid = paid; await write(); }
  return { ...inv, number };
}

/* Keeps the payments behind Money in step with the "already paid" amount on an invoice. Returns the amount that stands. */
async function recordPaid(inv: Invoice, how: { date?: string; note?: string; byStatus?: boolean }): Promise<number> {
  const db = (await getDb())!;
  const recorded = async () => (await db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE invoice_id = ?').bind(inv.id).first<{ n: number }>())?.n ?? 0;
  let paid = inv.paid;

  // a deposit taken on the shoot before it had an invoice now counts toward the invoice
  if (inv.shootId && inv.status !== 'void') {
    const moved = await db.prepare(`UPDATE payments SET invoice_id = ?1 WHERE shoot_id = ?2 AND invoice_id IS NULL AND kind = 'in'
      AND NOT EXISTS (SELECT 1 FROM invoices WHERE shoot_id = ?2 AND id != ?1 AND status != 'void')`).bind(inv.id, inv.shootId).run();
    if (moved.meta.changes) paid = Math.max(paid, await recorded());
  }
  const have = await recorded();
  if (paid > have) {
    // only if nobody recorded it a moment ago: pressing the button twice can't count the money twice
    await db.prepare(`INSERT INTO payments (created_at, date, kind, amount, client_id, shoot_id, invoice_id, note, by_status)
      SELECT ?1, ?2, 'in', ?3, ?4, ?5, ?6, ?7, ?8 WHERE (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE invoice_id = ?6) = ?9`)
      .bind(Date.now(), how.date ?? todayHere(), paid - have, inv.clientId ?? null, inv.shootId ?? null, inv.id, how.note ?? '', how.byStatus ? 1 : 0, have).run();
  } else if (paid < have) {
    // the amount was corrected downward: take it off the newest payments
    let extra = have - paid;
    const { results } = await db.prepare('SELECT id, amount FROM payments WHERE invoice_id = ? ORDER BY id DESC').bind(inv.id).all<{ id: number; amount: number }>();
    for (const p of results) {
      if (extra <= 0) break;
      if (p.amount <= extra) await db.prepare('DELETE FROM payments WHERE id = ?').bind(p.id).run();
      else await db.prepare('UPDATE payments SET amount = ? WHERE id = ?').bind(p.amount - extra, p.id).run();
      extra -= p.amount;
    }
  }
  await db.prepare('UPDATE payments SET client_id = ?, shoot_id = ? WHERE invoice_id = ?').bind(inv.clientId ?? null, inv.shootId ?? null, inv.id).run();
  return paid;
}

/* money added to or taken off an invoice from the money or shoot page. returns the payment's id */
export async function changeInvoicePaid(id: number, delta: number, how: { date?: string; note?: string; remove?: number }): Promise<number> {
  const db = await getDb();
  const inv = await getInvoice(id);
  if (!db || !inv) throw new Bad('that invoice was deleted. reload the page.');
  if (inv.status === 'void') { if (delta > 0) throw new Bad("that invoice is void, so it can't take a payment."); }
  const left = sums(inv).balance;
  if (delta > left && delta > 0) throw new Bad(left > 0 ? `only ${dollars(left)} is still owed on ${inv.number}.` : `${inv.number} is already paid.`);
  const settings = await getInvoiceSettings('', '');
  if (how.remove) await db.prepare('DELETE FROM payments WHERE id = ?').bind(how.remove).run();
  const paid = Math.max(0, (inv.paid ?? 0) + delta);
  const status = delta > 0 && delta === left ? 'paid' : inv.status === 'paid' && delta < 0 ? 'sent' : inv.status;
  await saveInvoice({ ...cleanInvoice(inv, settings), id, status, paid }, settings, delta > 0 ? { date: how.date ?? todayHere(), note: how.note } : {});
  return how.remove ?? (await db.prepare('SELECT MAX(id) AS id FROM payments WHERE invoice_id = ?').bind(id).first<{ id: number }>())?.id ?? 0;
}

/* the list's quick status change. marking paid also records the full amount as paid, like the editor does */
export async function setInvoiceStatus(id: number, status: InvoiceStatus) {
  const inv = await getInvoice(id);
  if (!inv) return null;
  const settings = await getInvoiceSettings('', '');
  const t = sums(inv);
  const saved = await saveInvoice({ ...cleanInvoice(inv, settings), id, status, paid: status === 'paid' && t.balance > 0 ? t.total : inv.paid ?? 0 }, settings);
  const after = sums(saved);
  return { id, status: saved.status, total: after.total, balance: after.balance };
}

export async function deleteInvoice(id: number) {
  const db = await getDb();
  if (await db?.prepare('SELECT 1 AS x FROM payments WHERE invoice_id = ?').bind(id).first()) throw new Bad('money is recorded on this invoice, so deleting it would change your totals. mark it void, or remove the payment first.');
  await db?.prepare('DELETE FROM invoices WHERE id = ?').bind(id).run();
}
