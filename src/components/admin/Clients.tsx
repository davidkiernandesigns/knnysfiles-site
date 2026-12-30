'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clientKind, dollars, dueText, owedLines, shootTotal, todayHere, whenText, type Client, type CrmData } from '@/content/crm';
import { Choice, Confirm, DateButton, Problem, TextField, useAct } from './parts';
import { send } from './send';
import { InvoiceLine, PaymentList, Reach } from './Shoots';

const kinds = ['all', 'lead', 'client', 'past'] as const;
const kindLabel = { all: 'everyone', lead: 'leads', client: 'clients', past: 'past' };
const paidBy = (id: number, data: CrmData) => data.payments.reduce((n, p) => n + (p.client_id === id && p.kind === 'in' ? p.amount : 0), 0);

export function ClientList({ data }: { data: CrmData }) {
  const router = useRouter();
  const { act, busy, error, setError } = useAct();
  const [kind, setKind] = useState<(typeof kinds)[number]>('all');
  const [query, setQuery] = useState('');
  const [owing, setOwing] = useState(false);
  const [sort, setSort] = useState('recent');
  const [adding, setAdding] = useState(false);
  const [n, setN] = useState({ name: '', email: '', phone: '' });
  const today = todayHere();
  const rows = useMemo(() => {
    const owed = new Map<number, number>();
    for (const l of owedLines(data, today)) if (l.clientId) owed.set(l.clientId, (owed.get(l.clientId) ?? 0) + l.amount);
    return data.clients.map((c) => {
      const times = [c.created_at, ...data.inquiries.filter((i) => i.client_id === c.id).map((i) => i.created_at), ...data.shoots.filter((s) => s.client_id === c.id).map((s) => s.updated_at)];
      return { c, kind: clientKind(c, data), owed: owed.get(c.id) ?? 0, paid: paidBy(c.id, data), shoots: data.shoots.filter((s) => s.client_id === c.id && s.status !== 'canceled').length, last: Math.max(...times) };
    });
  }, [data, today]);
  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((r) => (kind === 'all' || r.kind === kind) && (!owing || r.owed > 0) && (!q || [r.c.name, r.c.email, r.c.phone, r.c.notes].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'name' ? a.c.name.localeCompare(b.c.name) : sort === 'spent' ? b.paid - a.paid : b.last - a.last));

  const add = () => act('add', () => send('crm/clients', 'POST', { ...n, match: true }), (id) => router.push(`/admin/clients/${id}`));

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>clients</h1>
          <p>everyone who has asked, booked or paid. new inquiries add themselves.</p>
        </div>
        {!adding && <button type="button" className="btn" onClick={() => setAdding(true)}>add a client</button>}
      </div>
      {adding && (
        <form className="card" onSubmit={(e) => { e.preventDefault(); if (n.name.trim()) add(); else setError('add their name first.'); }}>
          <div className="fields">
            <TextField label="name" value={n.name} onChange={(v) => { setN({ ...n, name: v }); setError(''); }} />
            <TextField label="email" type="email" value={n.email} onChange={(v) => setN({ ...n, email: v })} />
            <TextField label="phone" type="tel" value={n.phone} onChange={(v) => setN({ ...n, phone: v })} />
          </div>
          <Problem text={error} />
          <div className="row-actions"><button type="submit" className="btn" disabled={Boolean(busy)}>save client</button><button type="button" className="btn ghost" onClick={() => setAdding(false)}>cancel</button></div>
        </form>
      )}
      {!data.clients.length ? (
        <div className="card blank"><h2>no clients yet</h2><p>when someone sends the book a shoot form, they show up here with everything they&apos;ve asked for, booked and paid.</p></div>
      ) : (
        <section className="card">
          <div className="card-head">
            <div className="inv-filters" role="group" aria-label="show">
              {kinds.map((k) => <button key={k} type="button" className="inv-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{kindLabel[k]} <span>{k === 'all' ? rows.length : rows.filter((r) => r.kind === k).length}</span></button>)}
              <button type="button" className="inv-chip" aria-pressed={owing} onClick={() => setOwing(!owing)}>owes money <span>{rows.filter((r) => r.owed > 0).length}</span></button>
            </div>
            <div className="inv-toolbar-right">
              <input className="inv-search" type="search" placeholder="search name, email, notes" aria-label="search clients" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select className="sort" aria-label="sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="recent">newest activity</option><option value="name">name</option><option value="spent">paid the most</option></select>
            </div>
          </div>
          {shown.length ? (
            <ul className="recs">
              {shown.map((r) => (
                <li key={r.c.id}>
                  <Link className="rec" href={`/admin/clients/${r.c.id}`}>
                    <span className="rec-main"><b>{r.c.name}</b><small>{r.c.email || r.c.phone || 'no contact details'}</small></span>
                    <span className="rec-when"><b>{r.shoots} {r.shoots === 1 ? 'shoot' : 'shoots'}</b><small suppressHydrationWarning>{r.c.follow_up ? `follow up: ${dueText(r.c.follow_up, today)}` : ' '}</small></span>
                    <span className="rec-money"><b>{dollars(r.paid)} paid</b><small className={r.owed ? 'owes' : undefined}>{r.owed ? `${dollars(r.owed)} owed` : ' '}</small></span>
                    <span className={`pill kind-${r.kind}`}>{r.kind}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">nobody matches. <button type="button" className="link" onClick={() => { setKind('all'); setOwing(false); setQuery(''); }}>show everyone</button></p>
          )}
        </section>
      )}
    </>
  );
}

const formOf = (c: Client) => ({ name: c.name, email: c.email, phone: c.phone, address: c.address, source: c.source, notes: c.notes });

export function ClientDetail({ client, data }: { client: Client; data: CrmData }) {
  const router = useRouter();
  const { act, busy, error, setError } = useAct();
  const today = todayHere();
  const [f, setF] = useState(() => formOf(client));
  const [saved, setSaved] = useState(() => formOf(client));
  const [said, setSaid] = useState('');
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setSaid(''); setError(''); };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const shoots = data.shoots.filter((s) => s.client_id === client.id);
  const invoices = data.invoices.filter((i) => i.clientId === client.id);
  const inquiries = data.inquiries.filter((i) => i.client_id === client.id);
  const payments = data.payments.filter((p) => p.client_id === client.id);
  const owed = owedLines(data, today).filter((l) => l.clientId === client.id).reduce((n, l) => n + l.amount, 0);
  const kind = clientKind(client, data);
  const history = shoots.length + invoices.length + inquiries.length + payments.length > 0;

  return (
    <>
      <div className="adm-head">
        <div>
          <Link className="back" href="/admin/clients">← all clients</Link>
          <h1 className="long-h">{client.name}</h1>
          <Reach client={client} />
        </div>
        <Link className="btn" href={`/admin/shoots/new?client=${client.id}`}>add a shoot</Link>
      </div>
      <Problem text={error} />
      <div className="glance glance--3">
        <div><span>shoots</span><b>{shoots.filter((s) => s.status !== 'canceled').length}</b></div>
        <div><span>paid so far</span><b>{dollars(paidBy(client.id, data))}</b></div>
        <div className={owed ? 'is-owed' : undefined}><span>still owed</span><b>{dollars(owed)}</b></div>
      </div>
      <div className="two-cols">
        <div className="stack">
          <section className="card">
            <h2 className="panel-title">shoots</h2>
            {shoots.length ? (
              <ul className="recs">
                {shoots.map((s) => (
                  <li key={s.id}><Link className="rec rec--short" href={`/admin/shoots/${s.id}`}>
                    <span className="rec-main"><b>{s.title}</b><small suppressHydrationWarning>{s.shoot_date ? whenText(s.shoot_date, today) : 'no date yet'}</small></span>
                    <span className="rec-money"><b>{shootTotal(s, data.invoices) ? dollars(shootTotal(s, data.invoices)) : ''}</b></span>
                    <span className={`pill stage stage-${s.status}`}>{s.status}</span>
                  </Link></li>
                ))}
              </ul>
            ) : <p className="empty">nothing booked yet.</p>}
          </section>
          {invoices.length > 0 && <section className="card"><h2 className="panel-title">invoices</h2><ul className="recs">{invoices.map((i) => <InvoiceLine key={i.id} invoice={i} today={today} />)}</ul></section>}
          {payments.length > 0 && <section className="card"><h2 className="panel-title">payments</h2><PaymentList payments={payments} /></section>}
          {inquiries.length > 0 && (
            <section className="card">
              <h2 className="panel-title">inquiries</h2>
              <ul className="recs">
                {inquiries.map((i) => (
                  <li key={i.id}><Link className="rec rec--short" href={`/admin/inquiries?id=${i.id}`}>
                    <span className="rec-main"><b>{i.type}</b><small>{i.shoot_date || 'no date given'}</small></span>
                    <span className={`pill ${i.status}`}>{i.status}</span>
                  </Link></li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="stack">
          <section className="card">
            <div className="card-head"><h2 className="panel-title">follow up</h2><DateButton value={client.follow_up} label="follow-up date" onPick={(d) => act('follow', () => send(`crm/clients/${client.id}`, 'PATCH', { follow_up: d }))} /></div>
            <p className="hint">pick a day and it shows up on home.</p>
          </section>
          <section className="card">
            <h2 className="panel-title">details</h2>
            <TextField label="name" value={f.name} onChange={(v) => set({ name: v })} />
            <TextField label="email" type="email" value={f.email} onChange={(v) => set({ email: v })} />
            <TextField label="phone" type="tel" value={f.phone} onChange={(v) => set({ phone: v })} />
            <TextField label="address" area value={f.address} onChange={(v) => set({ address: v })} />
            <TextField label="how they found you" value={f.source} onChange={(v) => set({ source: v })} />
            <TextField label="notes (only you see these)" area value={f.notes} onChange={(v) => set({ notes: v })} />
            <div className="row-actions">
              <button type="button" className="btn" disabled={!dirty || Boolean(busy)} onClick={() => act('save', () => send(`crm/clients/${client.id}`, 'PATCH', f), () => { setSaved(f); setSaid('saved.'); })}>{busy === 'save' ? 'saving…' : 'save details'}</button>
              <span className="empty" role="status">{dirty ? 'unsaved changes' : said}</span>
            </div>
          </section>
          <section className="card">
            <Choice label="this person is" value={kind === 'past' ? 'past' : 'now'} onChange={(v) => act('past', () => send(`crm/clients/${client.id}`, 'PATCH', { past: v === 'past' }))}
              options={[{ value: 'now', label: shoots.length || invoices.length ? 'a client' : 'a lead' }, { value: 'past', label: 'past, no longer active' }]} />
            {!history && <Confirm label="delete this person" sure="delete for good" busy={Boolean(busy)} onYes={() => act('delete', () => send(`crm/clients/${client.id}`, 'DELETE'), () => router.replace('/admin/clients'))} />}
          </section>
        </div>
      </div>
    </>
  );
}
