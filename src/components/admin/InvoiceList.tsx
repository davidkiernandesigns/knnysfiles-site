'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { isOverdue, todayHere } from '@/content/crm';
import type { InvoiceSettings, InvoiceStatus } from '@/content/invoice';
import { money } from './InvoicePaper';

const shortDate = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

export type ListItem = { id: number; number: string; status: InvoiceStatus; client: string; issueDate: string; dueDate: string; total: number; balance: number };

function Text({ label, value, onChange, area, hint, inputMode }: {
  label: string; value: string; onChange: (v: string) => void; area?: boolean; hint?: string; inputMode?: 'decimal' | 'numeric' | 'email' | 'url';
}) {
  const id = useId();
  return (
    <div className="lab">
      <label htmlFor={id}>{label}</label>
      {area ? <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} /> : <input id={id} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />}
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}

const today = todayHere;

type View = 'draft' | 'sent' | 'overdue' | 'paid' | 'void';
const views: { id: View; label: string }[] = [
  { id: 'draft', label: 'draft' },
  { id: 'sent', label: 'sent' },
  { id: 'overdue', label: 'overdue' },
  { id: 'paid', label: 'paid' },
  { id: 'void', label: 'void' },
];
/* the one-click next step for each state */
const nextStep: Partial<Record<View, { to: InvoiceStatus; label: string }>> = {
  draft: { to: 'sent', label: 'mark sent' },
  sent: { to: 'paid', label: 'mark paid' },
  overdue: { to: 'paid', label: 'mark paid' },
};

export function InvoiceList({ invoices: initial, initialSettings, paidThisYear }: { invoices: ListItem[]; initialSettings: InvoiceSettings; paidThisYear: number }) {
  const router = useRouter();
  const [invoices, setInvoices] = useState(initial);
  useEffect(() => setInvoices(initial), [initial]);
  const [filter, setFilter] = useState<View | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [listMsg, setListMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [s, setS] = useState(initialSettings);
  const [saved, setSaved] = useState(JSON.stringify(initialSettings));
  const [status, setStatus] = useState<{ text: string; err?: boolean } | null>(null);
  const [showDetails, setShowDetails] = useState(!initialSettings.payment && !initialSettings.address && initial.length === 0);

  const viewOf = (i: ListItem): View => (isOverdue(i, today()) ? 'overdue' : i.status);
  const counts = views.reduce((m, v) => ({ ...m, [v.id]: invoices.filter((i) => viewOf(i) === v.id).length }), {} as Record<View, number>);
  const q = query.trim().toLowerCase();
  const shown = invoices.filter((i) => (filter === 'all' || viewOf(i) === filter) && (!q || i.client.toLowerCase().includes(q) || i.number.toLowerCase().includes(q)));
  const owed = invoices.filter((i) => i.status === 'sent').reduce((n, i) => n + Math.max(0, i.balance), 0);
  const overdueTotal = invoices.filter((i) => viewOf(i) === 'overdue').reduce((n, i) => n + Math.max(0, i.balance), 0);
  const allShownSelected = shown.length > 0 && shown.every((i) => selected.has(i.id));

  const changeStatus = async (ids: number[], to: InvoiceStatus) => {
    setBusy((b) => new Set([...b, ...ids]));
    setListMsg(null);
    const results = await Promise.all(ids.map(async (id) => {
      const res = await fetch(`/api/admin/invoices/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: to }) }).catch(() => null);
      const data = (await res?.json().catch(() => null)) as { invoice?: { id: number; status: InvoiceStatus; total: number; balance: number } } | null;
      return res?.ok && data?.invoice ? data.invoice : null;
    }));
    const done = results.filter((r): r is NonNullable<typeof r> => Boolean(r));
    setInvoices((list) => list.map((i) => { const u = done.find((d) => d.id === i.id); return u ? { ...i, status: u.status, total: u.total, balance: u.balance } : i; }));
    setBusy((b) => new Set([...b].filter((id) => !ids.includes(id))));
    setSelected(new Set());
    router.refresh();
    if (done.length < ids.length) setListMsg({ text: `${ids.length - done.length} didn't update. try again.`, err: true });
    else setListMsg({ text: `${done.length === 1 ? invoices.find((i) => i.id === done[0].id)?.number : `${done.length} invoices`} marked ${to}.` });
  };

  const toggle = (id: number) => setSelected((sel) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => { setS((v) => ({ ...v, [key]: value })); setStatus(null); };
  const saveDetails = async () => {
    const res = await fetch('/api/admin/invoices/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { settings?: InvoiceSettings; error?: string } | null;
    if (res?.ok && data?.settings) {
      setS(data.settings);
      setSaved(JSON.stringify(data.settings));
      setStatus({ text: 'saved. new and reopened invoices use these details.' });
    } else setStatus({ text: data?.error ?? 'could not save. try again.', err: true });
  };

  return (
    <>
      <div className="tiles inv-tiles">
        <div className="tile"><span>waiting to be paid</span><b>{money(owed)}</b></div>
        <div className={`tile${overdueTotal > 0 ? ' tile--overdue' : ''}`}><span>overdue</span><b>{money(overdueTotal)}</b></div>
        <div className="tile"><span>paid this year</span><b>{money(paidThisYear)}</b></div>
      </div>

      <section className="card">
        <div className="card-head inv-toolbar">
          <div className="inv-filters" role="group" aria-label="show invoices">
            <button type="button" className="inv-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>all <span>{invoices.length}</span></button>
            {views.map((v) => (
              <button key={v.id} type="button" className={`inv-chip inv-chip--${v.id}`} aria-pressed={filter === v.id} disabled={!counts[v.id] && filter !== v.id} onClick={() => setFilter(filter === v.id ? 'all' : v.id)}>
                <i aria-hidden="true" />{v.label} <span>{counts[v.id]}</span>
              </button>
            ))}
          </div>
          <div className="inv-toolbar-right">
            <input className="inv-search" type="search" placeholder="search client or number" aria-label="search invoices" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Link className="btn" href="/admin/invoices/new">new invoice</Link>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="bulk has-selection inv-bulk" role="region" aria-label="selected invoices">
            <span className="bulk-label">{selected.size} selected</span>
            <span className="empty">mark as</span>
            {(['sent', 'paid', 'void', 'draft'] as InvoiceStatus[]).map((st) => (
              <button key={st} type="button" className={`btn ghost small inv-mark inv-mark--${st}`} onClick={() => changeStatus([...selected], st)}><i aria-hidden="true" />{st}</button>
            ))}
            <button type="button" className="btn ghost small" onClick={() => setSelected(new Set())}>clear</button>
          </div>
        )}
        {listMsg && <p className={`empty${listMsg.err ? ' err' : ''}`} role="status">{listMsg.text}</p>}

        {shown.length ? (
          <div className="inv-table" role="table" aria-label="invoices">
            <div className="inv-row inv-row--head" role="row">
              <span role="columnheader"><input type="checkbox" aria-label="select all shown" checked={allShownSelected} onChange={() => setSelected(allShownSelected ? new Set() : new Set(shown.map((i) => i.id)))} /></span>
              <span role="columnheader">number</span><span role="columnheader">client</span>
              <span role="columnheader">due</span><span role="columnheader" className="num">total</span><span role="columnheader" className="num">balance</span>
              <span role="columnheader">status</span><span role="columnheader" className="visually-hidden">next step</span>
            </div>
            {shown.map((i) => {
              const v = viewOf(i);
              const step = nextStep[v];
              const working = busy.has(i.id);
              return (
                <div key={i.id} role="row" className={`inv-row inv-row--${v}${selected.has(i.id) ? ' is-selected' : ''}${working ? ' is-busy' : ''}`}>
                  <span role="cell"><input type="checkbox" aria-label={`select ${i.number}`} checked={selected.has(i.id)} onChange={() => toggle(i.id)} /></span>
                  <span role="cell" className="inv-num"><Link href={`/admin/invoices/${i.id}`}>{i.number}</Link></span>
                  <span role="cell" className="inv-client"><Link href={`/admin/invoices/${i.id}`}>{i.client || 'no client yet'}</Link></span>
                  <span role="cell" className={v === 'overdue' ? 'err' : undefined}>{shortDate(i.dueDate)}</span>
                  <span role="cell" className="num">{money(i.total)}</span>
                  <span role="cell" className="num">{i.status === 'void' ? '—' : money(Math.max(0, i.balance))}</span>
                  <span role="cell">
                    <span className={`inv-status inv-status--${v}`}>
                      <i aria-hidden="true" />
                      <select aria-label={`status of ${i.number}`} value={i.status} disabled={working} onChange={(e) => changeStatus([i.id], e.target.value as InvoiceStatus)}>
                        <option value="draft">draft</option>
                        <option value="sent">{v === 'overdue' ? 'overdue' : 'sent'}</option>
                        <option value="paid">paid</option>
                        <option value="void">void</option>
                      </select>
                    </span>
                  </span>
                  <span role="cell" className="inv-next">
                    {step && <button type="button" className={`btn small inv-mark inv-mark--${step.to}`} disabled={working} onClick={() => changeStatus([i.id], step.to)}>{working ? '…' : step.label}</button>}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty">{invoices.length ? 'no invoices match.' : 'no invoices yet. make one from scratch, or from an inquiry with “make an invoice”.'}</p>
        )}
      </section>

      <section className="card" id="details">
        <div className="card-head">
          <div>
            <h2>your invoice details</h2>
            <p className="empty">printed on every invoice: who it&apos;s from, how to pay, and the small print.</p>
          </div>
          <button type="button" className="btn ghost small" aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>{showDetails ? 'close' : 'edit'}</button>
        </div>
        {showDetails && (
          <>
            <div className="fields">
              <Text label="business name" hint="the big name at the top, in your site's display font" value={s.business} onChange={(v) => set('business', v)} />
              <Text label="your name" value={s.owner} onChange={(v) => set('owner', v)} />
              <Text label="email" inputMode="email" value={s.email} onChange={(v) => set('email', v)} />
              <Text label="phone" value={s.phone} onChange={(v) => set('phone', v)} />
              <Text label="website" inputMode="url" value={s.website} onChange={(v) => set('website', v)} />
              <Text label="business address" area value={s.address} onChange={(v) => set('address', v)} />
              <div className="wide"><Text label="how to pay" area hint="one per line, e.g. venmo @kennygraham, zelle to your email, or a check made out to…" value={s.payment} onChange={(v) => set('payment', v)} /></div>
              <div className="wide"><Text label="small print" area hint="your terms, deposit or cancellation policy" value={s.terms} onChange={(v) => set('terms', v)} /></div>
              <Text label="sales tax % (default)" inputMode="decimal" hint="check with your accountant what applies to your shoots" value={String(s.taxRate)} onChange={(v) => { const n = Number(v); if (Number.isFinite(n)) set('taxRate', n); }} />
              <Text label="days until due (default)" inputMode="numeric" value={String(s.dueDays)} onChange={(v) => { const n = Number(v); if (Number.isFinite(n)) set('dueDays', n); }} />
              <Text label="number prefix" hint={`invoices are numbered ${s.prefix || 'INV'}-${today().slice(0, 4)}-001, -002 and so on`} value={s.prefix} onChange={(v) => set('prefix', v.toUpperCase())} />
            </div>
            <div className="row-actions">
              <button type="button" className="btn" disabled={JSON.stringify(s) === saved} onClick={saveDetails}>save details</button>
              {status && <span className={`empty${status.err ? ' err' : ''}`} role="status">{status.text}</span>}
            </div>
          </>
        )}
      </section>
    </>
  );
}
