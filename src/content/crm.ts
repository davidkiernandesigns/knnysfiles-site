/* The rules of the admin, shared by the server and the screens so no two places can disagree:
   what a shoot can be, what is owed, and what needs doing. Pure functions only. Money is in cents, dates are yyyy-mm-dd. */

export const TZ = 'America/New_York';
/* the calendar day where Knny works. the server runs on UTC, where "today" flips over in the early evening */
export const todayHere = (now: Date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const shootStages = ['booked', 'shot', 'editing', 'delivered', 'canceled'] as const;
export type ShootStage = (typeof shootStages)[number];
export const isOpenShoot = (s: { status: ShootStage }) => s.status !== 'delivered' && s.status !== 'canceled';

/* an inquiry that became a shoot follows it, so the two lists can't drift apart */
export const inquiryStatusFor = (stage: ShootStage) => (stage === 'delivered' ? 'done' : stage === 'canceled' ? 'lost' : 'booked');

export const startingSteps = ['confirm the details', 'get the deposit', 'shoot', 'edit', 'deliver the gallery', 'ask for a review'];
export const todoTypes = ['admin', 'editing', 'social post', 'outreach', 'personal', 'other'];

export type Step = { text: string; done: boolean; due: string | null };
export type Client = {
  id: number; created_at: number; updated_at: number; name: string; email: string; phone: string; address: string;
  notes: string; source: string; follow_up: string | null; past: number;
};
export type Shoot = {
  id: number; created_at: number; updated_at: number; client_id: number | null; inquiry_id: number | null; title: string; type: string;
  status: ShootStage; shoot_date: string | null; delivery_date: string | null; location: string; price: number; steps: Step[]; notes: string;
};
export type Payment = {
  id: number; created_at: number; date: string; kind: 'in' | 'out'; amount: number; client_id: number | null; shoot_id: number | null;
  invoice_id: number | null; note: string;
};
export type Todo = { id: number; created_at: number; title: string; type: string; due: string | null; done_at: number | null };
/* the parts of an inquiry and an invoice these rules read */
export type InquiryLite = { id: number; created_at: number; name: string; type: string; status: string; shoot_date: string; client_id: number | null };
export type InvoiceLite = {
  id: number; number: string; status: 'draft' | 'sent' | 'paid' | 'void'; client: string; dueDate: string; total: number; balance: number;
  clientId: number | null; shootId: number | null;
};
export type CrmData = { clients: Client[]; shoots: Shoot[]; payments: Payment[]; todos: Todo[]; inquiries: InquiryLite[]; invoices: InvoiceLite[] };

/* ---------- dates and money ---------- */
export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const daysBetween = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
export const dayText = (day: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts }).toLowerCase();
/* "today", "tomorrow", "fri, jan 1" this week, "jan 18" after that */
export function whenText(day: string, today: string) {
  const n = daysBetween(day, today);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return dayText(day, { month: 'short', day: 'numeric', ...(n > 0 && n < 7 ? { weekday: 'short' } : Math.abs(n) > 300 ? { year: 'numeric' } : {}) });
}
export function dueText(day: string, today: string) {
  const n = daysBetween(day, today);
  return n < 0 ? (n === -1 ? '1 day late' : `${-n} days late`) : whenText(day, today);
}
export const dollars = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });

/* ---------- what is owed: the one definition, used by every screen ---------- */
export const isOverdue = (i: Pick<InvoiceLite, 'status' | 'dueDate' | 'balance'>, today: string) => i.status === 'sent' && i.dueDate < today && i.balance > 0;
export const invoiceOwed = (i: Pick<InvoiceLite, 'status' | 'balance'>) => (i.status === 'sent' ? Math.max(0, i.balance) : 0);

const billing = (shoot: Shoot, invoices: InvoiceLite[]) => invoices.filter((i) => i.shootId === shoot.id && (i.status === 'sent' || i.status === 'paid'));
/* what a shoot costs: its invoices once one has gone out, otherwise the price typed on the shoot */
export function shootTotal(shoot: Shoot, invoices: InvoiceLite[]) {
  const billed = billing(shoot, invoices);
  return billed.length ? billed.reduce((n, i) => n + i.total, 0) : shoot.price;
}
export const shootPaid = (shoot: Shoot, payments: Payment[]) => payments.reduce((n, p) => n + (p.kind === 'in' && p.shoot_id === shoot.id ? p.amount : 0), 0);
export function shootOwed(shoot: Shoot, data: Pick<CrmData, 'payments' | 'invoices'>) {
  if (shoot.status === 'canceled') return 0;
  const billed = billing(shoot, data.invoices);
  return billed.length ? billed.reduce((n, i) => n + invoiceOwed(i), 0) : Math.max(0, shoot.price - shootPaid(shoot, data.payments));
}

export type OwedLine = { key: string; clientId: number | null; who: string; what: string; href: string; amount: number; due: string | null; late: boolean; invoiced: boolean };
/* every open balance once: sent invoices, then shoots with a price and no invoice out yet */
export function owedLines(data: CrmData, today: string): OwedLine[] {
  const name = new Map(data.clients.map((c) => [c.id, c.name]));
  const canceled = new Set(data.shoots.filter((s) => s.status === 'canceled').map((s) => s.id));
  const lines: OwedLine[] = [];
  for (const i of data.invoices) {
    const amount = i.shootId && canceled.has(i.shootId) ? 0 : invoiceOwed(i);
    if (amount) lines.push({ key: `i${i.id}`, clientId: i.clientId, who: i.client || name.get(i.clientId ?? 0) || 'no client yet', what: i.number, href: `/admin/invoices/${i.id}`, amount, due: i.dueDate, late: isOverdue(i, today), invoiced: true });
  }
  for (const s of data.shoots) {
    if (billing(s, data.invoices).length) continue;
    const amount = shootOwed(s, data);
    if (amount) lines.push({ key: `s${s.id}`, clientId: s.client_id, who: name.get(s.client_id ?? 0) ?? 'no client yet', what: s.title, href: `/admin/shoots/${s.id}`, amount, due: null, late: false, invoiced: false });
  }
  return lines.sort((a, b) => Number(b.late) - Number(a.late) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || b.amount - a.amount);
}

/* ---------- what needs doing ---------- */
export type Item = { key: string; group: 'now' | 'soon' | 'later'; title: string; note: string; href: string; due: string; step?: { shoot: number; i: number } };
export const openTodos = (todos: Todo[]) =>
  todos.filter((t) => !t.done_at).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || b.created_at - a.created_at);

export function attention(data: CrmData, today: string, missingAlt = 0): Item[] {
  const out: Item[] = [];
  const name = new Map(data.clients.map((c) => [c.id, c.name]));
  const group = (due: string): Item['group'] => { const n = daysBetween(due, today); return n <= 0 ? 'now' : n <= 7 ? 'soon' : 'later'; };
  const taken = new Set(data.shoots.map((s) => s.inquiry_id));
  const dayOf = (ms: number) => todayHere(new Date(ms));

  for (const i of data.inquiries) {
    const came = dayOf(i.created_at);
    const waited = Math.max(0, -daysBetween(came, today));
    if (i.status === 'new') {
      out.push({ key: `q${i.id}`, group: 'now', title: `reply to ${i.name}`, note: [i.type, waited === 0 ? 'came in today' : waited === 1 ? 'waiting 1 day' : `waiting ${waited} days`].join(' · '), href: `/admin/inquiries?id=${i.id}`, due: came });
    } else if (i.status === 'booked' && !taken.has(i.id)) {
      out.push({ key: `b${i.id}`, group: 'now', title: `add ${i.name}'s shoot`, note: 'marked booked, not in shoots yet', href: `/admin/shoots/new?inquiry=${i.id}`, due: came });
    }
  }
  for (const s of data.shoots) {
    const who = name.get(s.client_id ?? 0);
    const label = [who && !s.title.toLowerCase().includes(who.toLowerCase()) ? who : '', s.location].filter(Boolean).join(' · ');
    const href = `/admin/shoots/${s.id}`;
    if (s.status === 'booked' && s.shoot_date) {
      const past = s.shoot_date < today;
      out.push({ key: `s${s.id}`, group: group(s.shoot_date), title: past ? `did ${s.title} happen?` : `shoot: ${s.title}`, note: past ? `it was ${whenText(s.shoot_date, today)}. mark it shot or move the date` : [whenText(s.shoot_date, today), label].filter(Boolean).join(' · '), href, due: s.shoot_date });
    }
    if ((s.status === 'shot' || s.status === 'editing') && s.delivery_date) {
      out.push({ key: `d${s.id}`, group: group(s.delivery_date), title: `deliver ${s.title}`, note: [dueText(s.delivery_date, today), who && !s.title.toLowerCase().includes(who.toLowerCase()) ? who : ''].filter(Boolean).join(' · '), href, due: s.delivery_date });
    }
    if (isOpenShoot(s)) s.steps.forEach((step, i) => {
      if (!step.done && step.due) out.push({ key: `t${s.id}.${i}`, group: group(step.due), title: step.text, note: `${dueText(step.due, today)} · ${s.title}`, href, due: step.due, step: { shoot: s.id, i } });
    });
    if (s.status === 'delivered' && !billing(s, data.invoices).length) {
      const owed = shootOwed(s, data);
      if (owed) out.push({ key: `o${s.id}`, group: 'soon', title: `get paid for ${s.title}`, note: `${dollars(owed)} owed, no invoice sent`, href, due: s.delivery_date ?? today });
    }
  }
  const canceled = new Set(data.shoots.filter((s) => s.status === 'canceled').map((s) => s.id));
  for (const i of data.invoices) {
    const who = i.client || name.get(i.clientId ?? 0) || 'no client yet';
    const href = `/admin/invoices/${i.id}`;
    if (i.shootId && canceled.has(i.shootId)) continue;
    if (isOverdue(i, today)) out.push({ key: `v${i.id}`, group: 'now', title: `${who} owes ${dollars(i.balance)}`, note: `${i.number} · ${dueText(i.dueDate, today)}`, href, due: i.dueDate });
    else if (invoiceOwed(i)) out.push({ key: `v${i.id}`, group: group(i.dueDate) === 'later' ? 'later' : 'soon', title: `${dollars(i.balance)} due from ${who}`, note: `${i.number} · ${whenText(i.dueDate, today)}`, href, due: i.dueDate });
    else if (i.status === 'draft') out.push({ key: `v${i.id}`, group: 'later', title: `send ${i.number} to ${who}`, note: 'still a draft', href, due: i.dueDate });
  }
  for (const c of data.clients) if (c.follow_up) out.push({ key: `c${c.id}`, group: group(c.follow_up), title: `follow up with ${c.name}`, note: dueText(c.follow_up, today), href: `/admin/clients/${c.id}`, due: c.follow_up });
  if (missingAlt) out.push({ key: 'alt', group: 'later', title: `describe ${missingAlt} ${missingAlt === 1 ? 'photo' : 'photos'}`, note: 'read aloud to blind visitors, and used by google', href: '/admin/website#folders', due: '9999-12-31' });
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
}

/* lead: asked, nothing booked. client: has a shoot or an invoice, or has paid for something. past: set by hand */
export function clientKind(c: Client, data: Pick<CrmData, 'shoots' | 'invoices' | 'payments'>): 'lead' | 'client' | 'past' {
  if (c.past) return 'past';
  return data.shoots.some((s) => s.client_id === c.id && s.status !== 'canceled') || data.invoices.some((i) => i.clientId === c.id && i.status !== 'void') || data.payments.some((p) => p.client_id === c.id && p.kind === 'in') ? 'client' : 'lead';
}
