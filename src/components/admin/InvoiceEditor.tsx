'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import type { Theme } from '@/content/site';
import { totals, type Invoice, type InvoiceItem, type InvoiceSettings, type InvoiceStatus } from '@/content/invoice';
import { send, SIGNED_OUT } from './send';
import { InvoicePaper, longDate, money } from './InvoicePaper';

/* dollars in the form, cents in the invoice */
function Money({ label, id: given, cents, onChange }: { label?: string; id?: string; cents: number; onChange: (c: number) => void }) {
  const auto = useId();
  const id = given ?? auto;
  const [text, setText] = useState(cents ? (cents / 100).toFixed(2) : '');
  useEffect(() => {
    setText((t) => (Math.round(Number(t.replace(/[$,]/g, '')) * 100) === cents ? t : cents ? (cents / 100).toFixed(2) : ''));
  }, [cents]);
  return (
    <div className="lab">
      {label && <label htmlFor={id}>{label}</label>}
      <span className="money-in">
        <span aria-hidden="true">$</span>
        <input id={id} inputMode="decimal" value={text} placeholder="0.00"
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value.replace(/[$,]/g, ''));
            if (Number.isFinite(n)) onChange(Math.max(0, Math.round(n * 100)));
          }}
          onBlur={() => setText(cents ? (cents / 100).toFixed(2) : '')} />
      </span>
    </div>
  );
}

function Text({ label, value, onChange, area, type = 'text', placeholder }: {
  label: string; value: string; onChange: (v: string) => void; area?: boolean; type?: string; placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="lab">
      <label htmlFor={id}>{label}</label>
      {area
        ? <textarea id={id} rows={3} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

const statusText: Record<InvoiceStatus, string> = { draft: 'draft', sent: 'sent', paid: 'paid', void: 'void' };

type Person = { id: number; name: string; email: string; phone: string; address: string };

export function InvoiceEditor({ initial, settings, theme, clients, shoots }: { initial: Invoice; settings: InvoiceSettings; theme: Theme; clients: Person[]; shoots: { id: number; title: string; client_id: number | null }[] }) {
  const router = useRouter();
  const [inv, setInv] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [state, setState] = useState<{ text: string; err?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(inv) !== saved;
  const [percentOff, setPercentOff] = useState((initial.discountPercent ?? 0) > 0);
  const t = totals(inv);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof Invoice>(key: K, value: Invoice[K]) => { setInv((v) => ({ ...v, [key]: value })); setState(null); };
  const setClient = (key: keyof Invoice['client'], value: string) => setInv((v) => ({ ...v, client: { ...v.client, [key]: value } }));
  const setItem = (i: number, patch: Partial<InvoiceItem>) => setInv((v) => ({ ...v, items: v.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  /* picking someone fills in their details. what's typed on this invoice stays this invoice's own copy */
  const pickClient = (id: string) => {
    const c = clients.find((x) => x.id === Number(id));
    setState(null);
    setInv((v) => (c
      ? { ...v, clientId: c.id, client: { name: c.name, email: c.email, phone: c.phone, address: c.address }, shootId: shoots.find((s) => s.id === v.shootId)?.client_id === c.id ? v.shootId : null }
      : { ...v, clientId: null, shootId: null, client: { name: '', email: '', phone: '', address: '' } }));
  };
  const theirs = shoots.filter((s) => s.id === inv.shootId || (inv.clientId && s.client_id === inv.clientId));

  const save = async (patch: Partial<Invoice> = {}) => {
    if (saving) return null;
    setSaving(true);
    const body = { ...inv, ...patch };
    const res = await fetch(inv.id ? `/api/admin/invoices/${inv.id}` : '/api/admin/invoices', {
      method: inv.id ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { invoice?: Invoice; error?: string } | null;
    setSaving(false);
    if (res?.status === 401) { setState({ text: SIGNED_OUT, err: true }); return null; }
    if (!res?.ok || !data?.invoice) {
      setState({ text: data?.error ?? 'could not save. check your connection and try again.', err: true });
      return null;
    }
    setInv(data.invoice);
    setSaved(JSON.stringify(data.invoice));
    setState({ text: body.status === 'paid' && data.invoice.status === 'sent' ? `saved ${data.invoice.number}. it isn't fully paid, so it's marked sent.` : `saved ${data.invoice.number}.` });
    if (!inv.id) router.replace(`/admin/invoices/${data.invoice.id}`);
    else router.refresh();
    return data.invoice;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* the browser's print dialog has "save as pdf", so the sheet itself is the pdf */
  const print = async () => {
    const current = dirty || !inv.number ? await save() : inv;
    if (!current) return;
    const before = document.title;
    document.title = `${current.number} ${settings.business}`;
    window.print();
    document.title = before;
  };

  const mailto = () => {
    const lines = [
      `hi ${inv.client.name.split(' ')[0] || 'there'},`,
      '',
      `here's invoice ${inv.number} for ${inv.shoot || 'your shoot'}. the pdf is attached.`,
      '',
      `total: ${money(t.total)}`,
      t.paid > 0 ? `paid so far: ${money(t.paid)}` : null,
      `${t.paid > 0 ? 'balance' : 'amount'} due: ${money(Math.max(0, t.balance))} by ${longDate(inv.dueDate)}`,
      settings.payment ? `\nhow to pay:\n${settings.payment}` : null,
      '',
      'thank you!',
      settings.owner || settings.business,
    ].filter((l) => l !== null).join('\n');
    return `mailto:${encodeURIComponent(inv.client.email)}?subject=${encodeURIComponent(`invoice ${inv.number} from ${settings.business}`)}&body=${encodeURIComponent(lines)}`;
  };

  const remove = async () => {
    if (!inv.id || !window.confirm(`delete ${inv.number}? this can't be undone.`)) return;
    const r = await send(`invoices/${inv.id}`, 'DELETE');
    if (!r.ok) return setState({ text: r.error, err: true });
    router.replace('/admin/invoices');
    router.refresh();
  };

  return (
    <div className="inv-layout">
      <div className="inv-form">
        <div className="inv-bar">
          <Link href="/admin/invoices" className="btn ghost small">← all invoices</Link>
          <span className={`pill inv-${inv.status}`}>{statusText[inv.status]}</span>
        </div>

        <section className="card">
          <div className="card-head">
            <h2>client</h2>
            {inv.clientId ? <Link className="link" href={`/admin/clients/${inv.clientId}`}>client page</Link> : null}
          </div>
          <div className="fields">
            {clients.length > 0 && (
              <div className="lab">
                <label htmlFor="inv-who">who it&apos;s for</label>
                <select id="inv-who" value={inv.clientId ?? ''} onChange={(e) => pickClient(e.target.value)}>
                  <option value="">someone new</option>
                  {[...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.email ? `${c.name} (${c.email})` : c.name}</option>)}
                </select>
              </div>
            )}
            {theirs.length > 0 && (
              <div className="lab">
                <label htmlFor="inv-shoot">which shoot</label>
                <select id="inv-shoot" value={inv.shootId ?? ''} onChange={(e) => set('shootId', Number(e.target.value) || null)}>
                  <option value="">not linked to a shoot</option>
                  {theirs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
            )}
            <Text label="name" value={inv.client.name} onChange={(v) => setClient('name', v)} />
            <Text label="email" type="email" value={inv.client.email} onChange={(v) => setClient('email', v)} />
            <Text label="phone" value={inv.client.phone} onChange={(v) => setClient('phone', v)} />
            <div className="wide"><Text label="address (optional)" area value={inv.client.address} onChange={(v) => setClient('address', v)} /></div>
            <div className="wide"><Text label="what it's for" placeholder="wedding, june 14 2026, Mystic CT" value={inv.shoot} onChange={(v) => set('shoot', v)} /></div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>items</h2>
            <button type="button" className="btn ghost small" onClick={() => set('items', [...inv.items, { description: '', qty: 1, rate: 0 }])}>add a line</button>
          </div>
          <div className="inv-lines">
            {inv.items.map((item, i) => (
              <div className="inv-line" key={i}>
                <div className="lab inv-desc">
                  <label htmlFor={`d${i}`}>description</label>
                  <input id={`d${i}`} value={item.description} placeholder="full day coverage, 8 hours" onChange={(e) => setItem(i, { description: e.target.value })} />
                </div>
                <div className="lab inv-qty">
                  <label htmlFor={`q${i}`}>qty</label>
                  <input id={`q${i}`} inputMode="decimal" value={item.qty} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) setItem(i, { qty: Math.max(0, n) }); }} />
                </div>
                <Money label="rate" cents={item.rate} onChange={(c) => setItem(i, { rate: c })} />
                <span className="inv-amount">{money(Math.round(item.qty * item.rate))}</span>
                <button type="button" className="btn ghost small icon-btn" aria-label={`remove line ${i + 1}`} disabled={inv.items.length === 1}
                  onClick={() => set('items', inv.items.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
          <div className="fields inv-adjust">
            <div className="lab inv-discount">
              <span className="inv-discount-head">
                <label htmlFor={percentOff ? 'disc-pct' : 'disc-amt'}>discount</label>
                <span className="seg seg--tiny" role="group" aria-label="discount as">
                  <button type="button" aria-pressed={!percentOff} onClick={() => { setPercentOff(false); setInv((v) => ({ ...v, discountPercent: 0 })); }}>$</button>
                  <button type="button" aria-pressed={percentOff} onClick={() => { setPercentOff(true); setInv((v) => ({ ...v, discount: 0 })); }}>%</button>
                </span>
              </span>
              {percentOff ? (
                <span className="money-in money-in--pct">
                  <input id="disc-pct" inputMode="decimal" value={inv.discountPercent || ''} placeholder="0"
                    onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set('discountPercent', Math.max(0, Math.min(100, n))); }} />
                  <span aria-hidden="true">%</span>
                </span>
              ) : (
                <Money id="disc-amt" cents={inv.discount} onChange={(c) => set('discount', c)} />
              )}
              {percentOff && t.discount > 0 && <small className="hint">−{money(t.discount)}</small>}
            </div>
            <div className="lab">
              <label htmlFor="tax">sales tax %</label>
              <input id="tax" inputMode="decimal" value={inv.taxRate} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set('taxRate', Math.max(0, Math.min(30, n))); }} />
            </div>
            <Money label="already paid (deposit)" cents={inv.paid} onChange={(c) => set('paid', c)} />
            <div className="inv-totals">
              <span>total <b>{money(t.total)}</b></span>
              {t.paid > 0 && <span>balance <b>{money(Math.max(0, t.balance))}</b></span>}
            </div>
          </div>
        </section>

        <section className="card">
          <h2>dates and notes</h2>
          <div className="fields">
            <Text label="issued" type="date" value={inv.issueDate} onChange={(v) => set('issueDate', v)} />
            <Text label="due" type="date" value={inv.dueDate} onChange={(v) => set('dueDate', v)} />
            <div className="wide"><Text label="notes on this invoice (optional)" area placeholder="e.g. the retainer secures your date" value={inv.notes} onChange={(v) => set('notes', v)} /></div>
          </div>
          <p className="empty">your business details, how to pay and the small print come from <Link className="link" href="/admin/invoices#details">your invoice details</Link>.</p>
        </section>

        <section className="card inv-actions">
          <div className="row-actions">
            <button type="button" className="btn" onClick={() => save()} disabled={saving}>{saving ? 'saving…' : inv.id ? 'save' : 'save invoice'}</button>
            <button type="button" className="btn ghost" onClick={print}>print or save as pdf</button>
            <a className={`btn ghost${!inv.id || !inv.client.email ? ' is-off' : ''}`} href={inv.id && inv.client.email ? mailto() : undefined}>email it</a>
          </div>
          <div className="row-actions">
            <span className="empty">mark as</span>
            {(['sent', 'paid', 'void', 'draft'] as InvoiceStatus[]).filter((s) => s !== inv.status).map((s) => (
              <button key={s} type="button" className="btn ghost small" onClick={() => save({ status: s, ...(s === 'paid' && t.balance > 0 ? { paid: t.total } : {}) })}>{statusText[s]}</button>
            ))}
            {inv.id && <button type="button" className="btn danger small inv-delete" onClick={remove}>delete</button>}
          </div>
          <p className={`empty${state?.err ? ' err' : ''}`} role="status">
            {state?.text ?? (dirty ? 'unsaved changes' : inv.id ? 'all saved' : 'not saved yet')}
            {inv.client.email && inv.id ? '' : inv.id ? ' · add the client’s email to send it' : ''}
          </p>
          <p className="hint">&ldquo;email it&rdquo; opens your email app with a message written for you. attach the pdf you saved, then send.</p>
        </section>
      </div>

      <div className="inv-preview">
        <InvoicePaper invoice={inv} settings={settings} theme={theme} />
      </div>
    </div>
  );
}
