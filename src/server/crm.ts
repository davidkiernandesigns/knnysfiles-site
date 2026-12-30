import { cache } from 'react';
import { inquiryStatusFor, isDay, shootStages, startingSteps, todayHere, type Client, type CrmData, type Payment, type Shoot, type ShootStage, type Step, type Todo } from '@/content/crm';
import { Bad, findOrAddClient, text } from './clients';
import { getDb } from './db';
import { listInquiries } from './inquiries';
import { changeInvoicePaid, listInvoices } from './invoices';
import type { D1 } from './types';

/* Clients, shoots, payments and to-dos. Every write goes through the checks below, and only the fields that were sent
   are written, so a form that shows half a record can't blank the other half. */

export { Bad };

const need = (what: string, max = 200) => (v: unknown) => { const t = text(max)(v); if (!t) throw new Bad(`add ${what} first.`); return t; };
const day = (v: unknown) => { if (v == null || v === '') return null; if (!isDay(v)) throw new Bad("that date isn't valid."); return v; };
const mustDay = (v: unknown) => { const d = day(v); if (!d) throw new Bad('pick a date.'); return d; };
const cents = (v: unknown) => { const n = Number(v ?? 0); if (!Number.isInteger(n) || n < 0 || n > 100_000_000) throw new Bad("that amount isn't valid."); return n; };
const someCents = (v: unknown) => { const n = cents(v); if (!n) throw new Bad('enter an amount.'); return n; };
const ref = (v: unknown) => { if (v == null || v === '') return null; const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new Bad("that link isn't valid."); return n; };
const oneOf = (list: readonly string[]) => (v: unknown) => { if (!list.includes(String(v))) throw new Bad("that option isn't valid."); return String(v); };
const steps = (v: unknown) => {
  if (!Array.isArray(v) || v.length > 60) throw new Bad("those steps aren't valid.");
  return JSON.stringify(v.map((s) => ({ text: need('what the step is')(s?.text), done: Boolean(s?.done), due: day(s?.due) })));
};

const fields = {
  clients: { name: need('a name'), email: text(200), phone: text(60), address: text(400), notes: text(5000), source: text(200), follow_up: day, past: (v: unknown) => (v ? 1 : 0) },
  shoots: {
    client_id: ref, inquiry_id: ref, title: need('a title'), type: text(100), status: oneOf(shootStages), shoot_date: day, delivery_date: day,
    location: text(200), price: cents, steps, notes: text(5000),
  },
  payments: { date: mustDay, kind: oneOf(['in', 'out']), amount: someCents, client_id: ref, shoot_id: ref, invoice_id: ref, note: text(300) },
  todos: { title: need('what to do'), type: text(40), due: day, done_at: (v: unknown) => (v ? Date.now() : null) },
} as const;
export type Table = keyof typeof fields;
export const isTable = (t: string): t is Table => Object.hasOwn(fields, t);
const required: Record<Table, string[]> = { clients: ['name'], shoots: ['title'], payments: ['date', 'amount'], todos: ['title'] };
const stamped = new Set<Table>(['clients', 'shoots']);

type Body = Record<string, unknown>;
type Value = string | number | null;

function pick(table: Table, body: Body) {
  const out: Record<string, Value> = {};
  for (const [key, check] of Object.entries(fields[table]) as [string, (v: unknown) => Value][]) if (Object.hasOwn(body, key)) out[key] = check(body[key]);
  return out;
}

const db = async () => { const d = await getDb(); if (!d) throw new Bad('the database is not connected.'); return d; };

/* links have to point at something that exists */
async function checkLinks(d: D1, row: Record<string, Value>) {
  for (const [key, table] of [['client_id', 'clients'], ['shoot_id', 'shoots'], ['inquiry_id', 'inquiries'], ['invoice_id', 'invoices']]) {
    if (row[key] != null && !(await d.prepare(`SELECT 1 AS ok FROM ${table} WHERE id = ?`).bind(row[key]).first())) throw new Bad('what that links to was deleted. reload the page.');
  }
}

/* ---------- reading ---------- */
type ShootRow = Omit<Shoot, 'steps'> & { steps: string };
const shootFrom = (r: ShootRow): Shoot => ({
  ...r,
  status: shootStages.includes(r.status) ? r.status : 'booked',
  steps: (() => { try { return JSON.parse(r.steps) as Step[]; } catch { return []; } })(),
});

/* everything the crm screens need, read once per request */
export const loadCrm = cache(async (): Promise<Omit<CrmData, 'inquiries' | 'invoices'> & { inquiries: Awaited<ReturnType<typeof listInquiries>>; invoices: Awaited<ReturnType<typeof listInvoices>> }> => {
  const d = await getDb();
  if (!d) return { clients: [], shoots: [], payments: [], todos: [], inquiries: [], invoices: [] };
  await linkEverything(d).catch((error) => console.error('crm: could not link older records', error));
  const all = async <T>(sql: string) => (await d.prepare(sql).all<T>()).results;
  const [clients, shoots, payments, todos, inquiries, invoices] = await Promise.all([
    all<Client>('SELECT * FROM clients ORDER BY updated_at DESC LIMIT 5000'),
    all<ShootRow>('SELECT * FROM shoots ORDER BY COALESCE(shoot_date, \'9999\'), id LIMIT 5000'),
    all<Payment>('SELECT id, created_at, date, kind, amount, client_id, shoot_id, invoice_id, note FROM payments ORDER BY date DESC, id DESC LIMIT 10000'),
    all<Todo>('SELECT * FROM todos ORDER BY created_at DESC LIMIT 1000'),
    listInquiries(),
    listInvoices(),
  ]);
  return { clients, shoots: shoots.map(shootFrom), payments, todos, inquiries, invoices };
});

/* ---------- linking what was here before ---------- */
/* Inquiries and invoices from before the crm, and any whose link failed at the time, get their client here. Only the link
   is written, so it is safe to run on every visit; once everything is linked it finds nothing to do. */
async function linkEverything(d: D1) {
  const inquiries = (await d.prepare('SELECT id, name, email, source FROM inquiries WHERE client_id IS NULL ORDER BY id LIMIT 200').all<{ id: number; name: string; email: string; source: string }>()).results;
  for (const i of inquiries) {
    const client = await findOrAddClient(i);
    if (client) await d.prepare('UPDATE inquiries SET client_id = ? WHERE id = ? AND client_id IS NULL').bind(client, i.id).run();
  }
  const invoices = (await d.prepare("SELECT id, data FROM invoices WHERE client_id IS NULL AND status != 'void' ORDER BY id LIMIT 200").all<{ id: number; data: string }>()).results;
  for (const i of invoices) {
    let c: { name?: string; email?: string; phone?: string; address?: string } = {};
    try { c = JSON.parse(i.data).client ?? {}; } catch { /* unreadable: leave it unlinked */ }
    // without an email or phone there is no safe match, so the owner picks the client on the invoice
    if (!c.name || !(c.email || c.phone)) continue;
    const client = await findOrAddClient({ name: c.name, email: c.email, phone: c.phone, address: c.address });
    if (client) await d.prepare('UPDATE invoices SET client_id = ? WHERE id = ? AND client_id IS NULL').bind(client, i.id).run();
  }
  /* money already recorded on invoices, once, dated by the invoice because the real day wasn't kept */
  const unpaid = (await d.prepare(
    "SELECT id, status, data, client_id, shoot_id FROM invoices WHERE json_extract(data, '$.paid') > 0 AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = invoices.id) LIMIT 200",
  ).all<{ id: number; status: string; data: string; client_id: number | null; shoot_id: number | null }>()).results;
  for (const i of unpaid) {
    const inv = JSON.parse(i.data) as { paid: number; issueDate: string };
    await d.prepare(`INSERT INTO payments (created_at, date, kind, amount, client_id, shoot_id, invoice_id, note, by_status)
      SELECT ?1, ?2, 'in', ?3, ?4, ?5, ?6, 'dated by the invoice', ?7 WHERE NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = ?6)`)
      .bind(Date.now(), isDay(inv.issueDate) ? inv.issueDate : todayHere(), inv.paid, i.client_id, i.shoot_id, i.id, i.status === 'paid' ? 1 : 0).run();
  }
}

/* ---------- writing ---------- */
export async function addRecord(table: Table, body: Body): Promise<number> {
  const d = await db();
  // "match": someone typed in by hand who may already be here, by email or phone
  if (table === 'clients' && body.match) {
    const id = await findOrAddClient({ name: String(body.name ?? ''), email: String(body.email ?? ''), phone: String(body.phone ?? '') });
    if (!id) throw new Bad('add a name first.');
    return id;
  }
  const row = pick(table, body);
  for (const key of required[table]) if (row[key] == null) (fields[table] as Record<string, (v: unknown) => Value>)[key](null);
  await checkLinks(d, row);

  if (table === 'payments' && row.invoice_id) return payInvoice(d, row);
  if (table === 'payments' && row.shoot_id && row.kind !== 'out') {
    // the shoot has one invoice out: the money belongs to it, so the invoice shows it too
    const open = (await d.prepare("SELECT id FROM invoices WHERE shoot_id = ? AND status = 'sent'").bind(row.shoot_id).all<{ id: number }>()).results;
    if (open.length > 1) throw new Bad('this shoot has more than one open invoice. open the one they paid and record it there.');
    if (open.length === 1) return payInvoice(d, { ...row, invoice_id: open[0].id });
  }
  if (table === 'payments' && row.shoot_id && row.client_id == null) row.client_id = (await d.prepare('SELECT client_id FROM shoots WHERE id = ?').bind(row.shoot_id).first<{ client_id: number | null }>())?.client_id ?? null;
  if (table === 'shoots') {
    if (row.steps == null) row.steps = JSON.stringify(startingSteps.map((t) => ({ text: t, done: false, due: null })));
    if (row.inquiry_id) {
      const dup = await d.prepare('SELECT id FROM shoots WHERE inquiry_id = ?').bind(row.inquiry_id).first<{ id: number }>();
      if (dup) return dup.id; // pressed twice: the shoot is already there
      if (row.client_id == null) row.client_id = (await d.prepare('SELECT client_id FROM inquiries WHERE id = ?').bind(row.inquiry_id).first<{ client_id: number | null }>())?.client_id ?? null;
    }
  }
  const now = Date.now();
  const full: Record<string, Value> = { created_at: now, ...(stamped.has(table) ? { updated_at: now } : {}), ...row };
  const cols = Object.keys(full);
  const res = await d.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...Object.values(full)).run();
  const id = Number(res.meta.last_row_id);
  if (table === 'shoots' && row.inquiry_id) await followShoot(d, Number(row.inquiry_id), (row.status as ShootStage) ?? 'booked');
  return id;
}

export async function updateRecord(table: Table, id: number, body: Body): Promise<boolean> {
  const d = await db();
  if (table === 'shoots' && body.tick && typeof body.tick === 'object') return tickStep(d, id, body.tick as { i: number; text: string; done: boolean });
  const row = pick(table, body);
  if (table === 'payments') {
    const now = await d.prepare('SELECT invoice_id FROM payments WHERE id = ?').bind(id).first<{ invoice_id: number | null }>();
    // an invoice's money is changed on the invoice, so the two always agree. its date and note can be corrected here
    if (now?.invoice_id) for (const key of ['amount', 'kind', 'client_id', 'shoot_id', 'invoice_id']) if (key in row) throw new Bad('this came from an invoice. change the amount there.');
    if ('invoice_id' in row) throw new Bad('record invoice payments on the invoice.');
  }
  if ('inquiry_id' in row) delete row.inquiry_id;
  await checkLinks(d, row);
  if (stamped.has(table)) row.updated_at = Date.now();
  const cols = Object.keys(row);
  if (!cols.length || (cols.length === 1 && cols[0] === 'updated_at')) throw new Bad('nothing to save.');
  const res = await d.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(row), id).run();
  if (!res.meta.changes) return false;
  if (table === 'shoots') {
    const s = await d.prepare('SELECT inquiry_id, client_id, status FROM shoots WHERE id = ?').bind(id).first<{ inquiry_id: number | null; client_id: number | null; status: ShootStage }>();
    if (s?.inquiry_id && 'status' in row) await followShoot(d, s.inquiry_id, s.status);
    if (s && 'client_id' in row) await d.prepare('UPDATE payments SET client_id = ? WHERE shoot_id = ? AND invoice_id IS NULL').bind(s.client_id, id).run();
  }
  return true;
}

/* one step ticked from home or the shoot page. the text is checked too, in case the list changed in another tab */
async function tickStep(d: D1, id: number, tick: { i: number; text: string; done: boolean }) {
  const row = await d.prepare('SELECT steps FROM shoots WHERE id = ?').bind(id).first<{ steps: string }>();
  if (!row) return false;
  const list = JSON.parse(row.steps) as Step[];
  const step = list[Number(tick.i)];
  if (!step || step.text !== tick.text) throw new Bad('that step has changed. reload the page.');
  step.done = Boolean(tick.done);
  await d.prepare('UPDATE shoots SET steps = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(list), Date.now(), id).run();
  return true;
}

const followShoot = (d: D1, inquiry: number, stage: ShootStage) =>
  d.prepare('UPDATE inquiries SET status = ?, updated_at = ? WHERE id = ?').bind(inquiryStatusFor(stage), Date.now(), inquiry).run();

/* a payment typed in against an invoice goes through the invoice, which writes the ledger line itself */
async function payInvoice(d: D1, row: Record<string, Value>) {
  if (row.kind === 'out') throw new Bad('money out can\'t be linked to an invoice.');
  return changeInvoicePaid(Number(row.invoice_id), Number(row.amount), { date: String(row.date), note: String(row.note ?? '') });
}

export async function deleteRecord(table: Table, id: number): Promise<boolean> {
  const d = await db();
  const has = async (sql: string) => Boolean(await d.prepare(sql).bind(id).first());
  if (table === 'clients') {
    if (await has('SELECT 1 AS x FROM shoots WHERE client_id = ?1 UNION SELECT 1 FROM payments WHERE client_id = ?1 UNION SELECT 1 FROM invoices WHERE client_id = ?1 UNION SELECT 1 FROM inquiries WHERE client_id = ?1')) {
      throw new Bad('this person has history here, so they can\'t be deleted. mark them as past instead.');
    }
  }
  if (table === 'shoots' && (await has("SELECT 1 AS x FROM payments WHERE shoot_id = ?1 UNION SELECT 1 FROM invoices WHERE shoot_id = ?1 AND status != 'void'"))) {
    throw new Bad('this shoot has an invoice or payments, so it can\'t be deleted. mark it canceled instead.');
  }
  if (table === 'payments') {
    const p = await d.prepare('SELECT invoice_id, amount FROM payments WHERE id = ?').bind(id).first<{ invoice_id: number | null; amount: number }>();
    if (!p) return false;
    if (p.invoice_id) return Boolean(await changeInvoicePaid(p.invoice_id, -p.amount, { remove: id }));
  }
  const inquiry = table === 'shoots' ? (await d.prepare('SELECT inquiry_id FROM shoots WHERE id = ?').bind(id).first<{ inquiry_id: number | null }>())?.inquiry_id : null;
  const res = await d.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
  if (table === 'shoots') await d.prepare('UPDATE invoices SET shoot_id = NULL WHERE shoot_id = ?').bind(id).run();
  if (inquiry) await d.prepare("UPDATE inquiries SET status = 'replied', updated_at = ? WHERE id = ?").bind(Date.now(), inquiry).run();
  return Boolean(res.meta.changes);
}
