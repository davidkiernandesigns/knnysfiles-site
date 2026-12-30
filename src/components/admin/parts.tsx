'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { daysBetween, dueText, isDay, todayHere, todoTypes, type Item, type Todo } from '@/content/crm';
import Link from 'next/link';
import { send, type Sent } from './send';

/* Runs a change, shows what went wrong if it did, and brings every number on the page up to date. */
export function useAct() {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const act = async (key: string, job: () => Promise<Sent>, after?: (id?: number) => void) => {
    if (busy) return false;
    setBusy(key);
    setError('');
    const r = await job();
    setBusy('');
    if (!r.ok) { setError(r.error); return false; }
    if (after) after(r.id);
    router.refresh();
    return true;
  };
  return { act, busy, error, setError };
}

export const Problem = ({ text }: { text: string }) => (text ? <p className="problem" role="alert">{text}</p> : null);

/* A date as a small button that opens the phone's or browser's own calendar.
   iPhones fill in today the moment the calendar opens, so the pick is saved when it closes, not while it changes. */
export function DateButton({ value, onPick, label, empty = 'add a date', done }: { value: string | null; onPick: (day: string | null) => void; label: string; empty?: string; done?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const today = todayHere();
  // set from script, not as an attribute: the calendar's own "reset" goes back to the attribute, which stays empty
  useEffect(() => { if (input.current) input.current.value = value ?? ''; }, [value]);
  const commit = () => {
    const v = input.current?.value ?? '';
    if (v === (value ?? '')) return;
    if (!v || isDay(v)) onPick(v || null);
  };
  const late = !done && value !== null && daysBetween(value, today) < 0;
  return (
    <span className={`due${value ? '' : ' is-empty'}${late ? ' is-late' : ''}`}>
      {/* the words come from today's date, which the server and the browser can disagree on at midnight */}
      <span aria-hidden="true" suppressHydrationWarning>{value ? (done ? shortDay(value) : dueText(value, today)) : empty}</span>
      <input ref={input} type="date" aria-label={label} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* opens by itself where showPicker is missing */ } }} />
    </span>
  );
}
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).toLowerCase();

export function Tick({ done, label, onTick, disabled }: { done: boolean; label: string; onTick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" className="tick" aria-checked={done} aria-label={label} disabled={disabled} onClick={onTick}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 10.5 3.5 3.5L15 6.5" /></svg>
    </button>
  );
}

export function TextField({ label, value, onChange, area, type = 'text', placeholder, wide, hint, list }: {
  label: string; value: string; onChange: (v: string) => void; area?: boolean; type?: string; placeholder?: string; wide?: boolean; hint?: ReactNode; list?: string[];
}) {
  const id = useId();
  return (
    <div className={`lab${wide ? ' wide' : ''}${type === 'date' ? ' day-lab' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {area
        ? <textarea id={id} rows={3} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={type} value={value} placeholder={placeholder} list={list ? `${id}-l` : undefined} onChange={(e) => onChange(e.target.value)} />}
      {type === 'date' && !value && <span className="day-hint" aria-hidden="true">pick a day</span>}
      {list && <datalist id={`${id}-l`}>{list.map((x) => <option key={x} value={x} />)}</datalist>}
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}

export function Choice({ label, value, onChange, options, wide }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; wide?: boolean }) {
  const id = useId();
  return (
    <div className={`lab${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

/* dollars typed, cents kept. null while what's typed isn't an amount */
export const toCents = (typed: string): number | null => {
  const t = typed.replace(/[$,\s]/g, '');
  if (!t) return 0;
  return /^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : null;
};
export const fromCents = (c: number) => (c ? (c % 100 ? (c / 100).toFixed(2) : String(c / 100)) : '');
export function AmountField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="lab">
      <label htmlFor={id}>{label}</label>
      <span className="money-in"><span aria-hidden="true">$</span><input id={id} inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} /></span>
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}

/* asks once, right where the button was */
export function Confirm({ label, sure, onYes, busy }: { label: string; sure: string; onYes: () => void; busy?: boolean }) {
  const [asked, setAsked] = useState(false);
  return asked ? (
    <span className="row-actions">
      <button type="button" className="btn danger small" disabled={busy} onClick={onYes}>{sure}</button>
      <button type="button" className="btn ghost small" onClick={() => setAsked(false)}>keep it</button>
    </span>
  ) : (
    <button type="button" className="btn danger small" onClick={() => setAsked(true)}>{label}</button>
  );
}

/* ---------- home ---------- */
export function TodoCard({ todos }: { todos: Todo[] }) {
  const { act, busy, error } = useAct();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('');
  const [due, setDue] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const open = todos.filter((t) => !t.done_at);
  const done = todos.filter((t) => t.done_at).sort((a, b) => b.done_at! - a.done_at!).slice(0, 10);

  const add = () => act('add', () => send('crm/todos', 'POST', { title, type, due }), () => { setTitle(''); setType(''); setDue(null); });
  const row = (t: Todo) => (
    <li key={t.id} className={t.done_at ? 'is-done' : undefined}>
      <Tick done={Boolean(t.done_at)} label={t.title} disabled={Boolean(busy)} onTick={() => act(`t${t.id}`, () => send(`crm/todos/${t.id}`, 'PATCH', { done_at: !t.done_at }))} />
      <span className="do-text"><b>{t.title}</b>{t.type ? <small>{t.type}</small> : null}</span>
      {t.done_at
        ? <button type="button" className="btn ghost small" disabled={Boolean(busy)} onClick={() => act(`x${t.id}`, () => send(`crm/todos/${t.id}`, 'DELETE'))}>delete</button>
        : <DateButton value={t.due} label={`due date for ${t.title}`} onPick={(d) => act(`d${t.id}`, () => send(`crm/todos/${t.id}`, 'PATCH', { due: d }))} />}
    </li>
  );
  return (
    <section className="card do-card" aria-labelledby="todo-h">
      <h2 className="panel-title" id="todo-h">your to-dos</h2>
      <form className="do-add" onSubmit={(e) => { e.preventDefault(); if (title.trim()) add(); }}>
        <input aria-label="new to-do" placeholder="add something to do" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <select aria-label="kind of to-do" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">no type</option>
          {todoTypes.map((t) => <option key={t}>{t}</option>)}
        </select>
        <DateButton value={due} label="due date" onPick={setDue} />
        <button type="submit" className="btn" disabled={!title.trim() || busy === 'add'}>add</button>
      </form>
      <Problem text={error} />
      {open.length ? <ul className="do-list">{open.map(row)}</ul> : <p className="empty">nothing on your own list. add an edit to finish, a post to write, a lens to order.</p>}
      {done.length > 0 && (
        <>
          <button type="button" className="link-quiet do-more" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? 'hide finished' : `show finished (${done.length})`}</button>
          {showDone && <ul className="do-list">{done.map(row)}</ul>}
        </>
      )}
    </section>
  );
}

export function Attention({ title, tone, items, empty }: { title: string; tone: 'now' | 'soon' | 'later'; items: Item[]; empty?: string }) {
  const { act, busy, error } = useAct();
  const [all, setAll] = useState(false);
  if (!items.length && !empty) return null;
  const shown = all ? items : items.slice(0, 8);
  return (
    <section className={`card do-card do-card--${tone}`} aria-label={title}>
      <h2 className="panel-title">{title}{items.length ? <span className="do-count">{items.length}</span> : null}</h2>
      <Problem text={error} />
      {items.length ? (
        <ul className="do-list">
          {shown.map((i) => (
            <li key={i.key}>
              {i.step
                ? <Tick done={false} label={i.title} disabled={Boolean(busy)} onTick={() => act(i.key, () => send(`crm/shoots/${i.step!.shoot}`, 'PATCH', { tick: { i: i.step!.i, text: i.title, done: true } }))} />
                : <i className="do-dot" aria-hidden="true" />}
              <Link className="do-text do-link" href={i.href}><b>{i.title}</b><small>{i.note}</small></Link>
            </li>
          ))}
        </ul>
      ) : <p className="empty">{empty}</p>}
      {items.length > 8 && <button type="button" className="link-quiet do-more" onClick={() => setAll(!all)}>{all ? 'show fewer' : `show all ${items.length}`}</button>}
    </section>
  );
}
