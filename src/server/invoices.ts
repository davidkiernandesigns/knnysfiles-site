import { getDb } from './db';

/* Invoices the owner makes in /admin, stored in the database. Each invoice is one row: the number, status and total sit in their own columns for the list,
   and everything else is one JSON document. */

import { cleanInvoice, cleanSettings, defaultSettings, invoiceStatuses, totals, type Invoice, type InvoiceSettings, type InvoiceStatus } from '@/content/invoice';

export { cleanInvoice, cleanSettings, defaultSettings, invoiceStatuses, totals };
export type { Invoice, InvoiceSettings, InvoiceStatus };

/* ---------- storage ---------- */
type Row = { id: number; number: string; status: InvoiceStatus; data: string; total_cents: number; created_at: number; updated_at: number };

const fromRow = (r: Row): Invoice => {
  let data: Partial<Invoice> = {};
  try { data = JSON.parse(r.data); } catch { /* keep the columns at least */ }
  return { ...(data as Invoice), id: r.id, number: r.number, status: r.status };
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

export type InvoiceListItem = { id: number; number: string; status: InvoiceStatus; client: string; issueDate: string; dueDate: string; total: number; balance: number };

export async function listInvoices(): Promise<InvoiceListItem[]> {
  const db = await getDb();
  if (!db) return [];
  const { results } = await db.prepare('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 500').all<Row>();
  return results.map((r) => {
    const inv = fromRow(r);
    const t = totals({ items: inv.items ?? [], discount: inv.discount ?? 0, discountPercent: inv.discountPercent ?? 0, taxRate: inv.taxRate ?? 0, paid: inv.paid ?? 0 });
    return { id: r.id, number: r.number, status: r.status, client: inv.client?.name ?? '', issueDate: inv.issueDate, dueDate: inv.dueDate, total: t.total, balance: t.balance };
  });
}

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

export async function saveInvoice(inv: Invoice, settings: InvoiceSettings): Promise<Invoice> {
  const db = await getDb();
  if (!db) throw new Error('the database is not connected');
  const now = Date.now();
  const number = inv.number || (await nextNumber(settings.prefix, inv.issueDate.slice(0, 4)));
  const { id: _id, number: _n, status: _s, ...data } = inv;
  const total = totals(inv).total;
  if (inv.id) {
    await db.prepare('UPDATE invoices SET number = ?, status = ?, data = ?, total_cents = ?, updated_at = ? WHERE id = ?')
      .bind(number, inv.status, JSON.stringify(data), total, now, inv.id).run();
    return { ...inv, number };
  }
  const res = await db.prepare('INSERT INTO invoices (number, status, data, total_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(number, inv.status, JSON.stringify(data), total, now, now).run();
  return { ...inv, id: Number(res.meta.last_row_id), number };
}

/* the list's quick status change. marking paid also records the full amount as paid, like the editor does */
export async function setInvoiceStatus(id: number, status: InvoiceStatus) {
  const db = await getDb();
  if (!db) throw new Error('the database is not connected');
  const row = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first<Row>();
  if (!row) return null;
  const inv = fromRow(row);
  const t = totals({ items: inv.items ?? [], discount: inv.discount ?? 0, discountPercent: inv.discountPercent ?? 0, taxRate: inv.taxRate ?? 0, paid: inv.paid ?? 0 });
  const next = status === 'paid' && t.balance > 0 ? { ...inv, status, paid: t.total } : { ...inv, status };
  const { id: _id, number: _n, status: _s, ...data } = next;
  await db.prepare('UPDATE invoices SET status = ?, data = ?, updated_at = ? WHERE id = ?').bind(status, JSON.stringify(data), Date.now(), id).run();
  const after = totals({ items: next.items ?? [], discount: next.discount ?? 0, discountPercent: next.discountPercent ?? 0, taxRate: next.taxRate ?? 0, paid: next.paid ?? 0 });
  return { id, status, total: after.total, balance: after.balance };
}

export async function deleteInvoice(id: number) {
  const db = await getDb();
  await db?.prepare('DELETE FROM invoices WHERE id = ?').bind(id).run();
}
