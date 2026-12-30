/* Invoice types and math, shared by the server (src/server/invoices.ts) and the editor in the browser.
   Money is kept in cents so totals never pick up rounding errors. */

import { todayHere } from './crm';

export const invoiceStatuses = ['draft', 'sent', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

export type InvoiceItem = { description: string; qty: number; rate: number }; // rate in cents
export type Invoice = {
  id: number | null;
  number: string;
  status: InvoiceStatus;
  issueDate: string; // yyyy-mm-dd
  dueDate: string;
  client: { name: string; email: string; phone: string; address: string };
  shoot: string; // what the invoice is for, e.g. "wedding, june 14 2026, Mystic CT"
  items: InvoiceItem[];
  discount: number; // cents, used when discountPercent is 0
  discountPercent?: number; // e.g. 10 for 10% off; invoices saved before this existed have none and use the amount
  taxRate: number; // percent, e.g. 6.35
  paid: number; // cents already received, e.g. a deposit
  notes: string;
  inquiryId: number | null;
  clientId?: number | null; // the client and shoot it belongs to, kept in their own columns
  shootId?: number | null;
};

export type InvoiceSettings = {
  business: string;
  owner: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  payment: string; // how to pay: venmo, zelle, check...
  terms: string; // printed at the bottom of every invoice
  taxRate: number;
  dueDays: number;
  prefix: string;
};

export type Totals = { subtotal: number; discount: number; tax: number; total: number; paid: number; balance: number };

export function totals(inv: Pick<Invoice, 'items' | 'discount' | 'taxRate' | 'paid'> & { discountPercent?: number }): Totals {
  const subtotal = inv.items.reduce((n, i) => n + Math.round(i.qty * i.rate), 0);
  const pct = inv.discountPercent ?? 0;
  const discount = Math.min(pct > 0 ? Math.round((subtotal * pct) / 100) : inv.discount, subtotal);
  const tax = Math.round(((subtotal - discount) * inv.taxRate) / 100);
  const total = subtotal - discount + tax;
  return { subtotal, discount, tax, total, paid: inv.paid, balance: total - inv.paid };
}

/* ---------- cleaning: everything from the browser goes through here ---------- */
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const cents = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(100_000_000, Math.round(Number(v)))) : 0);
const date = (v: unknown, fallback: string) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);
const today = () => todayHere();
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function cleanInvoice(input: unknown, settings: InvoiceSettings): Invoice {
  const o = (input ?? {}) as Record<string, any>;
  const c = (o.client ?? {}) as Record<string, unknown>;
  const issueDate = date(o.issueDate, today());
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 50).map((i: Record<string, unknown>) => ({
    description: str(i?.description, 300),
    qty: Number.isFinite(Number(i?.qty)) ? Math.max(0, Math.min(10_000, Math.round(Number(i.qty) * 100) / 100)) : 1,
    rate: cents(i?.rate),
  }));
  return {
    id: Number.isInteger(o.id) ? o.id : null,
    number: str(o.number, 40).trim(),
    status: invoiceStatuses.includes(o.status) ? o.status : 'draft',
    issueDate,
    dueDate: date(o.dueDate, addDays(issueDate, settings.dueDays)),
    client: { name: str(c.name, 200), email: str(c.email, 200), phone: str(c.phone, 60), address: str(c.address, 400) },
    shoot: str(o.shoot, 300),
    items: items.length ? items : [{ description: '', qty: 1, rate: 0 }],
    discount: cents(o.discount),
    discountPercent: Number.isFinite(Number(o.discountPercent)) ? Math.max(0, Math.min(100, Math.round(Number(o.discountPercent) * 100) / 100)) : 0,
    taxRate: Number.isFinite(Number(o.taxRate)) ? Math.max(0, Math.min(30, Math.round(Number(o.taxRate) * 1000) / 1000)) : settings.taxRate,
    paid: cents(o.paid),
    notes: str(o.notes, 2000),
    inquiryId: Number.isInteger(o.inquiryId) ? o.inquiryId : null,
    clientId: Number.isInteger(o.clientId) ? o.clientId : null,
    shootId: Number.isInteger(o.shootId) ? o.shootId : null,
  };
}

export const defaultSettings = (name: string, email: string): InvoiceSettings => ({
  business: name,
  owner: '',
  email,
  phone: '',
  address: '',
  website: '',
  payment: '',
  terms: 'thank you for booking. payment is due by the date above.',
  taxRate: 0,
  dueDays: 14,
  prefix: 'INV',
});

export function cleanSettings(input: unknown, fallback: InvoiceSettings): InvoiceSettings {
  const o = (input ?? {}) as Record<string, unknown>;
  return {
    business: str(o.business, 120).trim() || fallback.business,
    owner: str(o.owner, 120),
    email: str(o.email, 200),
    phone: str(o.phone, 60),
    address: str(o.address, 400),
    website: str(o.website, 200),
    payment: str(o.payment, 1000),
    terms: str(o.terms, 1000),
    taxRate: Number.isFinite(Number(o.taxRate)) ? Math.max(0, Math.min(30, Math.round(Number(o.taxRate) * 1000) / 1000)) : 0,
    dueDays: Number.isFinite(Number(o.dueDays)) ? Math.max(0, Math.min(365, Math.round(Number(o.dueDays)))) : 14,
    prefix: str(o.prefix, 12).replace(/[^A-Za-z0-9-]/g, '').toUpperCase() || 'INV',
  };
}
