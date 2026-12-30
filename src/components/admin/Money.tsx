'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { dollars, dueText, owedLines, todayHere, type CrmData, type Payment } from '@/content/crm';
import { AmountField, Choice, Problem, TextField, toCents, useAct } from './parts';
import { send } from './send';
import { PaymentList } from './Shoots';

const monthName = (m: string, long = false) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: long ? 'long' : 'short', timeZone: 'UTC' }).toLowerCase();
const sum = (list: Payment[], kind: 'in' | 'out') => list.reduce((n, p) => n + (p.kind === kind ? p.amount : 0), 0);

export function MoneyBoard({ data }: { data: CrmData }) {
  const today = todayHere();
  const thisYear = today.slice(0, 4);
  const years = [...new Set([thisYear, ...data.payments.map((p) => p.date.slice(0, 4))])].sort().reverse();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const inYear = data.payments.filter((p) => p.date.startsWith(year));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => {
    const list = inYear.filter((p) => p.date.startsWith(m));
    return { m, in: sum(list, 'in'), out: sum(list, 'out') };
  });
  const top = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const shown = month ? inYear.filter((p) => p.date.startsWith(month)) : inYear;
  const came = sum(shown, 'in');
  const went = sum(shown, 'out');
  const owed = useMemo(() => owedLines(data, today), [data, today]);
  const owedTotal = owed.reduce((n, l) => n + l.amount, 0);
  const loose = owed.reduce((n, l) => n + (l.invoiced ? 0 : l.amount), 0);

  const client = new Map(data.clients.map((c) => [c.id, c.name]));
  const shoot = new Map(data.shoots.map((s) => [s.id, s.title]));
  const invoice = new Map(data.invoices.map((i) => [i.id, i]));
  const who = (p: Payment) => {
    const inv = p.invoice_id ? invoice.get(p.invoice_id) : undefined;
    const text = client.get(p.client_id ?? 0) ?? inv?.client ?? shoot.get(p.shoot_id ?? 0) ?? '';
    return { text: [text, inv?.number].filter(Boolean).join(' · '), href: inv ? `/admin/invoices/${inv.id}` : p.shoot_id ? `/admin/shoots/${p.shoot_id}` : p.client_id ? `/admin/clients/${p.client_id}` : undefined };
  };

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>money</h1>
          <p>what came in, what went out, and who still owes. it keeps track; it doesn&apos;t take payments.</p>
        </div>
        {!adding && <button type="button" className="btn" onClick={() => setAdding(true)}>add money in or out</button>}
      </div>
      {adding && <AddMoney data={data} onClose={() => setAdding(false)} />}

      <div className="glance">
        <div><span>in, {month ? monthName(month, true) : year}</span><b>{dollars(came)}</b></div>
        <div><span>out, {month ? monthName(month, true) : year}</span><b>{dollars(went)}</b></div>
        <div><span>kept</span><b>{came - went < 0 ? '−' : ''}{dollars(Math.abs(came - went))}</b></div>
        <div className={owedTotal ? 'is-owed' : undefined}><span>still owed to you</span><b>{dollars(owedTotal)}</b></div>
      </div>

      <section className="card" aria-label="month by month">
        <div className="card-head">
          <h2 className="panel-title">month by month</h2>
          <span className="row-actions">
            <span className="money-key"><i className="k-in" />in <i className="k-out" />out</span>
            {years.length > 1 && <select className="sort" aria-label="year" value={year} onChange={(e) => { setYear(e.target.value); setMonth(null); }}>{years.map((y) => <option key={y}>{y}</option>)}</select>}
          </span>
        </div>
        <div className="months">
          {months.map((m) => (
            <button key={m.m} type="button" aria-pressed={month === m.m} aria-label={`${monthName(m.m, true)}: ${dollars(m.in)} in, ${dollars(m.out)} out`} onClick={() => setMonth(month === m.m ? null : m.m)}>
              <span className="month-bars" aria-hidden="true"><i className="k-in" style={{ height: `${(m.in / top) * 100}%` }} /><i className="k-out" style={{ height: `${(m.out / top) * 100}%` }} /></span>
              <small>{monthName(m.m)}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="two-cols two-cols--even">
        <section className="card">
          <div className="card-head"><h2 className="panel-title">{month ? monthName(month, true) : year}</h2>{month && <button type="button" className="link-quiet" onClick={() => setMonth(null)}>show all of {year}</button>}</div>
          {shown.length ? <PaymentList payments={shown} who={who} limit={500} /> : <p className="empty">{data.payments.length ? 'nothing recorded here.' : 'nothing recorded yet. marking an invoice paid adds it here by itself.'}</p>}
        </section>
        <section className="card">
          <h2 className="panel-title">who still owes</h2>
          {owed.length ? (
            <>
              <ul className="recs">
                {owed.map((l) => (
                  <li key={l.key}><Link className="rec rec--short" href={l.href}>
                    <span className="rec-main"><b>{l.who}</b><small suppressHydrationWarning>{[l.what, l.due ? (l.late ? dueText(l.due, today) : `due ${dueText(l.due, today)}`) : 'no invoice sent'].join(' · ')}</small></span>
                    <span className="rec-money"><b className={l.late ? 'owes' : undefined}>{dollars(l.amount)}</b></span>
                  </Link></li>
                ))}
              </ul>
              {loose > 0 && loose < owedTotal && <p className="hint">{dollars(loose)} of this hasn&apos;t been invoiced yet.</p>}
            </>
          ) : <p className="empty">nobody owes you anything right now.</p>}
        </section>
      </div>
    </>
  );
}

function AddMoney({ data, onClose }: { data: CrmData; onClose: () => void }) {
  const { act, busy, error, setError } = useAct();
  const [f, setF] = useState({ kind: 'in', amount: '', date: todayHere(), link: '', note: '' });
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setError(''); };
  const name = new Map(data.clients.map((c) => [c.id, c.name]));
  const links = [
    { value: '', label: f.kind === 'in' ? 'nothing in particular' : 'the business in general' },
    ...(f.kind === 'in' ? data.invoices.filter((i) => i.status !== 'void' && i.balance > 0).map((i) => ({ value: `invoice_id:${i.id}`, label: `invoice ${i.number}, ${i.client || 'no client'} (${dollars(i.balance)} left)` })) : []),
    ...data.shoots.filter((s) => s.status !== 'canceled').map((s) => ({ value: `shoot_id:${s.id}`, label: `shoot: ${s.title}` })),
    ...data.clients.map((c) => ({ value: `client_id:${c.id}`, label: `client: ${name.get(c.id)}` })),
  ];
  const save = () => {
    const amount = toCents(f.amount);
    if (!amount) return setError('enter the amount, like 500 or 500.50.');
    const [key, id] = f.link.split(':');
    act('add', () => send('crm/payments', 'POST', { kind: f.kind, amount, date: f.date, note: f.note, ...(key ? { [key]: Number(id) } : {}) }), onClose);
  };
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="seg seg--fit" role="group" aria-label="in or out">
        <button type="button" aria-pressed={f.kind === 'in'} onClick={() => set({ kind: 'in' })}>money in</button>
        <button type="button" aria-pressed={f.kind === 'out'} onClick={() => set({ kind: 'out', link: f.link.startsWith('invoice') ? '' : f.link })}>money out</button>
      </div>
      <div className="fields">
        <AmountField label="amount" value={f.amount} onChange={(v) => set({ amount: v })} />
        <TextField label="date" type="date" value={f.date} onChange={(v) => set({ date: v })} />
        <Choice label="for" value={f.link} onChange={(v) => set({ link: v })} options={links} />
        <TextField label="note" placeholder={f.kind === 'in' ? 'print sale, venmo' : 'gas, second shooter, gear'} value={f.note} onChange={(v) => set({ note: v })} />
      </div>
      <Problem text={error} />
      <div className="row-actions"><button type="submit" className="btn" disabled={Boolean(busy)}>{busy ? 'saving…' : 'save'}</button><button type="button" className="btn ghost" onClick={onClose}>cancel</button></div>
    </form>
  );
}
