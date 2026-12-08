'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import type { InvoiceSettings, InvoiceStatus } from '@/content/invoice';
import { longDate, money } from './InvoicePaper';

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

const today = () => new Date().toISOString().slice(0, 10);

export function InvoiceList({ invoices, initialSettings }: { invoices: ListItem[]; initialSettings: InvoiceSettings }) {
  const [filter, setFilter] = useState<'all' | 'open' | 'paid'>('all');
  const [s, setS] = useState(initialSettings);
  const [saved, setSaved] = useState(JSON.stringify(initialSettings));
  const [status, setStatus] = useState<{ text: string; err?: boolean } | null>(null);
  const [showDetails, setShowDetails] = useState(!initialSettings.payment && !initialSettings.address && invoices.length === 0);

  const overdue = (i: ListItem) => i.status === 'sent' && i.dueDate < today() && i.balance > 0;
  const open = invoices.filter((i) => i.status === 'sent' || i.status === 'draft');
  const shown = invoices.filter((i) => (filter === 'all' ? true : filter === 'paid' ? i.status === 'paid' : i.status === 'sent' || i.status === 'draft'));
  const owed = invoices.filter((i) => i.status === 'sent').reduce((n, i) => n + Math.max(0, i.balance), 0);
  const paidThisYear = invoices.filter((i) => i.status === 'paid' && i.issueDate.startsWith(today().slice(0, 4))).reduce((n, i) => n + i.total, 0);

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
        <div className="tile"><span>paid this year</span><b>{money(paidThisYear)}</b></div>
        <div className="tile"><span>open invoices</span><b>{open.length}</b></div>
      </div>

      <section className="card">
        <div className="card-head">
          <div className="seg" role="group" aria-label="show">
            {(['all', 'open', 'paid'] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
          <Link className="btn" href="/admin/invoices/new">new invoice</Link>
        </div>
        {shown.length ? (
          <div className="inv-table" role="table" aria-label="invoices">
            <div className="inv-row inv-row--head" role="row">
              <span role="columnheader">number</span><span role="columnheader">client</span><span role="columnheader">issued</span>
              <span role="columnheader">due</span><span role="columnheader" className="num">total</span><span role="columnheader">status</span>
            </div>
            {shown.map((i) => (
              <Link key={i.id} href={`/admin/invoices/${i.id}`} className="inv-row" role="row">
                <span role="cell" className="inv-num">{i.number}</span>
                <span role="cell">{i.client || <span className="empty">no client yet</span>}</span>
                <span role="cell">{longDate(i.issueDate)}</span>
                <span role="cell" className={overdue(i) ? 'err' : undefined}>{longDate(i.dueDate)}</span>
                <span role="cell" className="num">{money(i.total)}</span>
                <span role="cell"><span className={`pill inv-${overdue(i) ? 'overdue' : i.status}`}>{overdue(i) ? 'overdue' : i.status}</span></span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="empty">{invoices.length ? 'nothing here.' : 'no invoices yet. make one from scratch, or from an inquiry with “make an invoice”.'}</p>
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
