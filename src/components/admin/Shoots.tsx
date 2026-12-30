'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  dayText, dollars, dueText, invoiceOwed, isOverdue, shootOwed, shootPaid, shootStages, shootTotal, todayHere, whenText,
  type Client, type InvoiceLite, type Payment, type Shoot, type ShootStage, type Step,
} from '@/content/crm';
import { AmountField, Choice, Confirm, DateButton, fromCents, Problem, TextField, Tick, toCents, useAct } from './parts';
import { send } from './send';

const clientOptions = (clients: Client[]) => [
  { value: '', label: 'no client yet' },
  ...[...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: String(c.id), label: c.email ? `${c.name} (${c.email})` : c.name })),
];

/* ---------- list ---------- */
type View = 'open' | 'all' | ShootStage;
export function ShootList({ shoots, clients, invoices, payments }: { shoots: Shoot[]; clients: Client[]; invoices: InvoiceLite[]; payments: Payment[] }) {
  const [view, setView] = useState<View>('open');
  const [query, setQuery] = useState('');
  const today = todayHere();
  const name = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const inView = (s: Shoot, v: View) => v === 'all' || (v === 'open' ? s.status !== 'delivered' && s.status !== 'canceled' : s.status === v);
  const q = query.trim().toLowerCase();
  const shown = shoots
    .filter((s) => inView(s, view) && (!q || [s.title, s.type, s.location, name.get(s.client_id ?? 0)].join(' ').toLowerCase().includes(q)))
    // what's next first; finished work newest first
    .sort((a, b) => (view === 'delivered' || view === 'canceled' ? (b.shoot_date ?? '').localeCompare(a.shoot_date ?? '') : (a.shoot_date ?? '9999').localeCompare(b.shoot_date ?? '9999')) || b.id - a.id);

  if (!shoots.length) {
    return (
      <div className="card blank">
        <h2>no shoots yet</h2>
        <p>when an inquiry says yes, open it and press &ldquo;book it&rdquo;. you can also add one by hand. each shoot keeps its date, price, checklist and invoice together.</p>
        <p className="row-actions"><Link className="btn" href="/admin/shoots/new">add a shoot</Link><Link className="btn ghost" href="/admin/inquiries">open inquiries</Link></p>
      </div>
    );
  }
  return (
    <section className="card">
      <div className="card-head">
        <div className="inv-filters" role="group" aria-label="show shoots">
          {(['open', ...shootStages, 'all'] as View[]).map((v) => {
            const n = shoots.filter((s) => inView(s, v)).length;
            return <button key={v} type="button" className={`inv-chip stage-${v}`} aria-pressed={view === v} disabled={!n && view !== v} onClick={() => setView(v)}>{v !== 'open' && v !== 'all' && <i aria-hidden="true" />}{v} <span>{n}</span></button>;
          })}
        </div>
        <input className="inv-search" type="search" placeholder="search shoots" aria-label="search shoots" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {shown.length ? (
        <ul className="recs">
          {shown.map((s) => {
            const owed = shootOwed(s, { invoices, payments });
            const total = shootTotal(s, invoices);
            const done = s.steps.filter((x) => x.done).length;
            return (
              <li key={s.id}>
                <Link href={`/admin/shoots/${s.id}`} className="rec">
                  <span className="rec-main"><b>{s.title}</b><small>{[name.get(s.client_id ?? 0), s.location].filter(Boolean).join(' · ') || 'no client yet'}</small></span>
                  <span className="rec-when" suppressHydrationWarning><b>{s.shoot_date ? whenText(s.shoot_date, today) : 'no date'}</b>
                    <small>{(s.status === 'shot' || s.status === 'editing') && s.delivery_date ? `deliver: ${dueText(s.delivery_date, today)}` : s.steps.length ? `${done} of ${s.steps.length} steps` : ' '}</small></span>
                  <span className="rec-money"><b>{total ? dollars(total) : 'no price'}</b><small>{owed ? `${dollars(owed)} owed` : total && s.status !== 'canceled' ? 'paid' : ' '}</small></span>
                  <span className={`pill stage stage-${s.status}`}>{s.status}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">no shoots match.</p>}
    </section>
  );
}

/* ---------- one shoot ---------- */
export type ShootDraft = { client_id: number | null; inquiry_id: number | null; title: string; type: string; shoot_date: string | null; location: string; notes: string; asked?: string };
type FormState = { title: string; client: string; newName: string; newEmail: string; newPhone: string; type: string; shoot_date: string; delivery_date: string; location: string; price: string; notes: string };

function DayField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <TextField label={label} type="date" value={value} onChange={onChange} />;
}

function ShootFields({ f, set, clients, types, isNew }: { f: FormState; set: (patch: Partial<FormState>) => void; clients: Client[]; types: string[]; isNew?: boolean }) {
  const options = clientOptions(clients);
  return (
    <div className="fields">
      <TextField label="name of the shoot" wide placeholder="maya & james, wedding" value={f.title} onChange={(v) => set({ title: v })} />
      <Choice label="client" value={f.client} onChange={(v) => set({ client: v })} options={isNew ? [...options, { value: 'new', label: '+ someone new' }] : options} />
      <TextField label="kind of shoot" value={f.type} onChange={(v) => set({ type: v })} list={types} />
      {f.client === 'new' && (
        <>
          <TextField label="their name" value={f.newName} onChange={(v) => set({ newName: v })} />
          <TextField label="their email" type="email" value={f.newEmail} onChange={(v) => set({ newEmail: v })} />
          <TextField label="their phone" type="tel" value={f.newPhone} onChange={(v) => set({ newPhone: v })} />
        </>
      )}
      <DayField label="shoot date" value={f.shoot_date} onChange={(v) => set({ shoot_date: v })} />
      <DayField label="deliver by" value={f.delivery_date} onChange={(v) => set({ delivery_date: v })} />
      <TextField label="location" value={f.location} onChange={(v) => set({ location: v })} />
      <AmountField label="price" value={f.price} onChange={(v) => set({ price: v })} hint={toCents(f.price) === null ? <span className="warn-text">type an amount like 1200 or 1200.50</span> : undefined} />
      <TextField label="notes (only you see these)" area wide value={f.notes} onChange={(v) => set({ notes: v })} />
    </div>
  );
}
const body = (f: FormState) => ({
  title: f.title, client_id: f.client && f.client !== 'new' ? Number(f.client) : null, type: f.type, shoot_date: f.shoot_date || null, delivery_date: f.delivery_date || null,
  location: f.location, price: toCents(f.price) ?? 0, notes: f.notes,
});

export function NewShoot({ draft, clients, types }: { draft: ShootDraft; clients: Client[]; types: string[] }) {
  const router = useRouter();
  const { act, busy, error, setError } = useAct();
  const [f, setF] = useState<FormState>({
    title: draft.title, client: draft.client_id ? String(draft.client_id) : '', newName: '', newEmail: '', newPhone: '', type: draft.type,
    shoot_date: draft.shoot_date ?? '', delivery_date: '', location: draft.location, price: '', notes: draft.notes,
  });
  const save = () => {
    if (!f.title.trim()) return setError('give the shoot a name first.');
    if (toCents(f.price) === null) return setError("that price isn't an amount.");
    if (f.client === 'new' && !f.newName.trim()) return setError("add the client's name, or pick someone from the list.");
    act('save', async () => {
      const row: Record<string, unknown> = { ...body(f), inquiry_id: draft.inquiry_id };
      if (f.client === 'new') {
        const c = await send('crm/clients', 'POST', { name: f.newName, email: f.newEmail, phone: f.newPhone, match: true });
        if (!c.ok) return c;
        row.client_id = c.id;
        // if the shoot itself fails after this, trying again uses the client just made
        setF((x) => ({ ...x, client: String(c.id) }));
      }
      return send('crm/shoots', 'POST', row);
    }, (id) => router.replace(`/admin/shoots/${id}`));
  };
  return (
    <section className="card">
      {draft.asked && <p className="note">they asked for: {draft.asked}</p>}
      <ShootFields f={f} set={(p) => { setF((x) => ({ ...x, ...p })); setError(''); }} clients={clients} types={types} isNew />
      <Problem text={error} />
      <div className="row-actions">
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={save}>{busy ? 'saving…' : 'save shoot'}</button>
        <Link className="btn ghost" href={draft.inquiry_id ? `/admin/inquiries?id=${draft.inquiry_id}` : '/admin/shoots'}>cancel</Link>
      </div>
    </section>
  );
}

const formOf = (s: Shoot): FormState => ({
  title: s.title, client: s.client_id ? String(s.client_id) : '', newName: '', newEmail: '', newPhone: '', type: s.type, shoot_date: s.shoot_date ?? '', delivery_date: s.delivery_date ?? '',
  location: s.location, price: fromCents(s.price), notes: s.notes,
});

export function ShootDetail({ shoot, client, clients, invoices, payments, types }: { shoot: Shoot; client: Client | null; clients: Client[]; invoices: InvoiceLite[]; payments: Payment[]; types: string[] }) {
  const router = useRouter();
  const { act, busy, error, setError } = useAct();
  const today = todayHere();
  const [f, setF] = useState(() => formOf(shoot));
  const [saved, setSaved] = useState(() => formOf(shoot));
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  const [said, setSaid] = useState('');

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = () => {
    if (toCents(f.price) === null) return setError("that price isn't an amount.");
    act('save', () => send(`crm/shoots/${shoot.id}`, 'PATCH', body(f)), () => { setSaved(f); setSaid('saved.'); });
  };
  const setSteps = (steps: Step[]) => act('steps', () => send(`crm/shoots/${shoot.id}`, 'PATCH', { steps }));
  const stage = (status: ShootStage) => act(status, () => send(`crm/shoots/${shoot.id}`, 'PATCH', { status }));

  const mine = invoices.filter((i) => i.shootId === shoot.id);
  const live = mine.filter((i) => i.status !== 'void');
  const billed = live.some((i) => i.status !== 'draft');
  const total = shootTotal(shoot, invoices);
  const paid = shootPaid(shoot, payments);
  const owed = shootOwed(shoot, { invoices, payments });

  return (
    <>
      <div className="adm-head">
        <div>
          <Link className="back" href="/admin/shoots">← all shoots</Link>
          <h1 className="long-h">{shoot.title}</h1>
          <p suppressHydrationWarning>{[shoot.type, shoot.shoot_date ? whenText(shoot.shoot_date, today) : 'no date yet', shoot.location].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      <div className="stages" role="group" aria-label="stage">
        {shootStages.map((s) => (
          <button key={s} type="button" className={`stage-${s}`} aria-pressed={shoot.status === s} disabled={Boolean(busy)} onClick={() => shoot.status !== s && stage(s)}>{s}</button>
        ))}
      </div>
      <Problem text={error} />

      <div className="two-cols">
        <div className="stack">
          <Checklist steps={shoot.steps} busy={Boolean(busy)} onChange={setSteps} onTick={(i, done) => act('tick', () => send(`crm/shoots/${shoot.id}`, 'PATCH', { tick: { i, text: shoot.steps[i].text, done } }))} />
          <section className="card">
            <h2 className="panel-title">details</h2>
            <ShootFields f={f} set={(p) => { setF((x) => ({ ...x, ...p })); setSaid(''); setError(''); }} clients={clients} types={types} />
            <div className="row-actions">
              <button type="button" className="btn" disabled={!dirty || Boolean(busy)} onClick={save}>{busy === 'save' ? 'saving…' : 'save details'}</button>
              <span className="empty" role="status">{dirty ? 'unsaved changes' : said}</span>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <h2 className="panel-title">money</h2>
            <dl className="sums">
              <div><dt>{billed ? 'invoiced' : 'price'}</dt><dd>{dollars(total)}</dd></div>
              <div><dt>paid</dt><dd>{dollars(paid)}</dd></div>
              <div className={owed ? 'is-owed' : undefined}><dt>still owed</dt><dd>{dollars(owed)}</dd></div>
            </dl>
            {billed && shoot.price > 0 && shoot.price !== total && <p className="hint">an invoice has gone out, so its total is used instead of the {dollars(shoot.price)} price.</p>}
            {live.length ? (
              <ul className="recs">{mine.map((i) => <InvoiceLine key={i.id} invoice={i} today={today} />)}</ul>
            ) : (
              <Link className="btn ghost" href={`/admin/invoices/new?shoot=${shoot.id}`}>make an invoice</Link>
            )}
            <PaymentList payments={payments.filter((p) => p.shoot_id === shoot.id)} />
            {shoot.status !== 'canceled' && <AddPayment fixed={{ shoot_id: shoot.id, client_id: shoot.client_id }} suggest={owed} />}
          </section>

          <section className="card">
            <h2 className="panel-title">client</h2>
            {client ? (
              <>
                <p><Link className="link" href={`/admin/clients/${client.id}`}>{client.name}</Link></p>
                <Reach client={client} />
              </>
            ) : <p className="empty">no client yet. pick one under details.</p>}
            {shoot.inquiry_id && <p><Link className="link" href={`/admin/inquiries?id=${shoot.inquiry_id}`}>read their inquiry</Link></p>}
          </section>
          <div className="row-actions">
            <Confirm label="delete this shoot" sure="delete for good" busy={Boolean(busy)} onYes={() => act('delete', () => send(`crm/shoots/${shoot.id}`, 'DELETE'), () => router.replace('/admin/shoots'))} />
          </div>
        </div>
      </div>
    </>
  );
}

function Checklist({ steps, busy, onChange, onTick }: { steps: Step[]; busy: boolean; onChange: (s: Step[]) => Promise<boolean>; onTick: (i: number, done: boolean) => void }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const put = (i: number, patch: Partial<Step>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <section className="card do-card">
      <div className="card-head">
        <h2 className="panel-title">checklist{steps.length ? <span className="do-count">{steps.filter((s) => s.done).length} of {steps.length}</span> : null}</h2>
        {steps.length > 0 && <button type="button" className="link-quiet" onClick={() => setEditing(!editing)}>{editing ? 'done editing' : 'edit steps'}</button>}
      </div>
      {steps.length > 0 && (
        <ul className="do-list">
          {steps.map((s, i) => (
            <li key={`${i}-${s.text}`} className={s.done ? 'is-done' : undefined}>
              {editing ? (
                <>
                  <input className="do-edit" aria-label={`step ${i + 1}`} defaultValue={s.text} maxLength={200} onBlur={(e) => { const t = e.target.value.trim(); if (t && t !== s.text) put(i, { text: t }); }} />
                  <button type="button" className="btn ghost small icon-btn" aria-label={`move ${s.text} up`} disabled={busy || i === 0} onClick={() => { const n = [...steps]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); }}>↑</button>
                  <button type="button" className="btn danger small icon-btn" aria-label={`remove ${s.text}`} disabled={busy} onClick={() => onChange(steps.filter((_, j) => j !== i))}>×</button>
                </>
              ) : (
                <>
                  <Tick done={s.done} label={s.text} disabled={busy} onTick={() => onTick(i, !s.done)} />
                  <span className="do-text"><b>{s.text}</b></span>
                  <DateButton value={s.due} done={s.done} label={`date for ${s.text}`} onPick={(d) => put(i, { due: d })} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="do-add do-add--short" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await onChange([...steps, { text: text.trim(), done: false, due: null }]))) setText(''); }}>
        <input aria-label="new step" placeholder="add a step" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn ghost" disabled={!text.trim() || busy}>add</button>
      </form>
    </section>
  );
}

/* ---------- pieces shared with clients and money ---------- */
export function InvoiceLine({ invoice: i, today }: { invoice: InvoiceLite; today: string }) {
  const late = isOverdue(i, today);
  return (
    <li>
      <Link className="rec rec--short" href={`/admin/invoices/${i.id}`}>
        <span className="rec-main"><b>{i.number}</b><small>{i.status === 'sent' ? `due ${whenText(i.dueDate, today)}` : ' '}</small></span>
        <span className="rec-money"><b>{dollars(i.total)}</b><small>{invoiceOwed(i) ? `${dollars(invoiceOwed(i))} owed` : ' '}</small></span>
        <span className={`pill inv-${late ? 'overdue' : i.status}`}>{late ? 'overdue' : i.status}</span>
      </Link>
    </li>
  );
}

export function Reach({ client }: { client: Pick<Client, 'email' | 'phone'> }) {
  if (!client.email && !client.phone) return <p className="empty">no email or phone saved.</p>;
  const tel = client.phone.replace(/[^\d+]/g, '');
  return (
    <p className="row-actions">
      {client.email && <a className="btn ghost small" href={`mailto:${client.email}`}>email</a>}
      {tel && <a className="btn ghost small" href={`sms:${tel}`}>text</a>}
      {tel && <a className="btn ghost small" href={`tel:${tel}`}>call</a>}
    </p>
  );
}

export function PaymentList({ payments, who, limit = 200 }: { payments: Payment[]; who?: (p: Payment) => { text: string; href?: string }; limit?: number }) {
  const { act, busy, error } = useAct();
  const [open, setOpen] = useState<number | null>(null);
  if (!payments.length) return null;
  return (
    <>
      <Problem text={error} />
      <ul className="recs pays">
        {payments.slice(0, limit).map((p) => {
          const w = who?.(p);
          return (
            <li key={p.id}>
              <button type="button" className="rec rec--pay" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className="rec-main"><b>{w?.text || p.note || (p.kind === 'in' ? 'payment' : 'expense')}</b><small>{[dayText(p.date, { month: 'short', day: 'numeric', year: 'numeric' }), w?.text ? p.note : ''].filter(Boolean).join(' · ')}</small></span>
                <span className={`rec-money pay-${p.kind}`}><b>{p.kind === 'in' ? '+' : '−'}{dollars(p.amount)}</b></span>
              </button>
              {open === p.id && (
                <div className="pay-edit">
                  <DateButton value={p.date} done label="payment date" onPick={(d) => d && act('date', () => send(`crm/payments/${p.id}`, 'PATCH', { date: d }))} />
                  <input aria-label="note" placeholder="note" defaultValue={p.note} maxLength={300} onBlur={(e) => e.target.value.trim() !== p.note && act('note', () => send(`crm/payments/${p.id}`, 'PATCH', { note: e.target.value }))} />
                  {w?.href && <Link className="btn ghost small" href={w.href}>open</Link>}
                  <Confirm label="remove" sure="remove it" busy={Boolean(busy)} onYes={() => act('del', () => send(`crm/payments/${p.id}`, 'DELETE'), () => setOpen(null))} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function AddPayment({ fixed, suggest = 0 }: { fixed: { shoot_id?: number | null; client_id?: number | null }; suggest?: number }) {
  const { act, busy, error, setError } = useAct();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<string>(todayHere());
  const [note, setNote] = useState('');
  if (!open) return <button type="button" className="btn ghost" onClick={() => { setAmount(''); setDate(todayHere()); setOpen(true); }}>record a payment</button>;
  const save = () => {
    const c = toCents(amount);
    if (!c) return setError('enter the amount, like 500 or 500.50.');
    act('pay', () => send('crm/payments', 'POST', { ...fixed, kind: 'in', amount: c, date, note }), () => { setOpen(false); setNote(''); });
  };
  return (
    <form className="pay-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <AmountField label="amount received" value={amount} onChange={(v) => { setAmount(v); setError(''); }} hint={suggest ? <button type="button" className="link" onClick={() => setAmount(fromCents(suggest))}>all of it, {dollars(suggest)}</button> : undefined} />
      <TextField label="date" type="date" value={date} onChange={setDate} />
      <TextField label="note" wide placeholder="deposit, venmo" value={note} onChange={setNote} />
      <Problem text={error} />
      <div className="row-actions wide">
        <button type="submit" className="btn" disabled={Boolean(busy)}>{busy ? 'saving…' : 'save payment'}</button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>cancel</button>
      </div>
    </form>
  );
}
