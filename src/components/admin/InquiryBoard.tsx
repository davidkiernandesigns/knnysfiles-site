'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { whenText, todayHere, type ShootStage } from '@/content/crm';
import { send } from './send';

type Status = 'new' | 'replied' | 'booked' | 'done' | 'lost';
type Inquiry = {
  id: number; created_at: number; name: string; email: string; type: string; shoot_date: string;
  location: string; message: string; status: Status; notes: string; source: string; client_id: number | null;
};
export type InquiryShoot = { id: number; inquiry_id: number | null; status: ShootStage; shoot_date: string | null };

const statuses: Status[] = ['new', 'replied', 'booked', 'done', 'lost'];
/* how long it has been waiting: 40m, 5h, 2d, then the date */
const age = (ms: number) => {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  const d = Math.round(m / 1440);
  return d < 60 ? `${d}d` : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
};
const TWO_DAYS = 48 * 3600 * 1000;
const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function InquiryBoard({ initial, openFirst, shoots }: { initial: Inquiry[]; openFirst?: number; shoots: InquiryShoot[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  useEffect(() => setItems(initial), [initial]);
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(
    (openFirst && initial.some((i) => i.id === openFirst) ? openFirst : initial[0]?.id) ?? null,
  );
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState('');
  const [failed, setFailed] = useState('');
  const [asked, setAsked] = useState(false); // the email app was opened: did it get sent?
  const [reading, setReading] = useState(Boolean(openFirst)); // phones show the list or one inquiry
  useEffect(() => { if (openFirst) { setOpenId(openFirst); setReading(true); } }, [openFirst]);
  const open = (id: number) => {
    setOpenId(id); setReading(true); setConfirm(false); setSaved(''); setFailed(''); setAsked(false);
    // each inquiry has its own address, for reload and for sharing between the phone and the computer
    window.history.replaceState(null, '', `/admin/inquiries?id=${id}`);
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length };
    for (const s of statuses) c[s] = items.filter((i) => i.status === s).length;
    return c;
  }, [items]);

  const shown = items.filter(
    (i) =>
      (filter === 'all' || i.status === filter) &&
      (!query || `${i.name} ${i.email} ${i.type} ${i.location} ${i.message}`.toLowerCase().includes(query.toLowerCase())),
  );
  const current = items.find((i) => i.id === openId) ?? null;

  const shoot = current ? shoots.find((x) => x.inquiry_id === current.id) : undefined;

  const patch = async (id: number, change: Partial<Pick<Inquiry, 'status' | 'notes'>>) => {
    const before = items;
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)));
    setSaved(''); setFailed('');
    const r = await send(`inquiries/${id}`, 'PATCH', change);
    if (r.ok) { setSaved('saved'); if (change.status) router.refresh(); }
    else { setFailed(r.error); if (change.status) setItems(before); }
  };

  const remove = async (id: number) => {
    const r = await send(`inquiries/${id}`, 'DELETE');
    setConfirm(false);
    if (!r.ok) return setFailed(r.error);
    setItems((list) => list.filter((i) => i.id !== id));
    setOpenId(null);
    setReading(false);
    window.history.replaceState(null, '', '/admin/inquiries');
    router.refresh();
  };

  if (!items.length) {
    return (
      <div className="card blank">
        <h2>no inquiries yet</h2>
        <p>they land here, and in your email, when someone sends the book a shoot form. share your site link in your instagram bio to get the first one.</p>
      </div>
    );
  }

  return (
    <>
      <div className="adm-head">
        <div className="seg" role="group" aria-label="filter">
          {(['all', ...statuses] as const).map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s} {counts[s]}</button>
          ))}
        </div>
        <input style={{ maxWidth: 260 }} type="search" placeholder="search" aria-label="search inquiries" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className={`board${reading && current ? ' is-reading' : ''}`}>
        <div className="inq-list">
          {shown.length ? (
            shown.map((i) => (
              <button key={i.id} type="button" className="inq" aria-current={i.id === openId} onClick={() => open(i.id)}>
                <span className="l1"><b>{i.name}</b><span className={`pill ${i.status}`}>{i.status}</span></span>
                <small>{i.type}{i.shoot_date ? ` · ${i.shoot_date}` : ''}</small>
                <small className={i.status === 'new' && Date.now() - i.created_at > TWO_DAYS ? 'waiting' : undefined} title={when(i.created_at)} suppressHydrationWarning>{i.status === 'new' ? `waiting ${age(i.created_at)}` : age(i.created_at)}</small>
              </button>
            ))
          ) : (
            <p className="empty">nothing matches.</p>
          )}
        </div>

        {current ? (
          <section className="card detail" aria-label="inquiry">
            <button type="button" className="back back--phone" onClick={() => setReading(false)}>← all inquiries</button>
            <div className="card-head"><h2>{current.name}</h2>{current.client_id && <Link className="link" href={`/admin/clients/${current.client_id}`}>client page</Link>}</div>
            <dl>
              <dt>email</dt><dd><a href={`mailto:${current.email}`}>{current.email}</a></dd>
              <dt>shoot</dt><dd>{current.type}</dd>
              <dt>date</dt><dd>{current.shoot_date || 'not given'}</dd>
              <dt>location</dt><dd>{current.location || 'not given'}</dd>
              <dt>came from</dt><dd>{current.source || 'direct'}</dd>
              <dt>received</dt><dd>{when(current.created_at)}</dd>
            </dl>
            {current.message ? <p className="msg">{current.message}</p> : null}
            {shoot ? (
              <Link className="note follow" href={`/admin/shoots/${shoot.id}`}>
                <span className={`pill stage stage-${shoot.status}`}>{shoot.status}</span>
                <span suppressHydrationWarning>this is a shoot now{shoot.shoot_date ? `: ${whenText(shoot.shoot_date, todayHere())}` : ''}</span><b>open it</b>
              </Link>
            ) : (
              <>
                <div className="row-actions">
                  <Link className="btn" href={`/admin/shoots/new?inquiry=${current.id}`}>book it</Link>
                  <a className="btn ghost" href={`mailto:${current.email}?subject=${encodeURIComponent(`re: your ${current.type} shoot`)}`} onClick={() => current.status === 'new' && setAsked(true)}>reply by email</a>
                  <Link className="btn ghost" href={`/admin/invoices/new?inquiry=${current.id}`}>make an invoice</Link>
                </div>
                {asked && current.status === 'new' && (
                  <div className="note follow" role="status">
                    <span>did you send it?</span>
                    <button type="button" className="btn small" onClick={() => { setAsked(false); patch(current.id, { status: 'replied' }); }}>yes, mark replied</button>
                    <button type="button" className="btn ghost small" onClick={() => setAsked(false)}>not yet</button>
                  </div>
                )}
                <div className="statuses" role="group" aria-label="status">
                  {statuses.map((s) => (
                    <button key={s} type="button" aria-pressed={current.status === s} onClick={() => current.status !== s && patch(current.id, { status: s })}>{s}</button>
                  ))}
                </div>
              </>
            )}
            <label className="lab">
              notes (only you see these)
              <textarea
                key={current.id}
                defaultValue={current.notes}
                onBlur={(e) => e.target.value !== current.notes && patch(current.id, { notes: e.target.value })}
              />
            </label>
            <div className="row-actions">
              {shoot && <a className="btn ghost" href={`mailto:${current.email}?subject=${encodeURIComponent(`re: your ${current.type} shoot`)}`}>email them</a>}
              {confirm ? (
                <>
                  <button type="button" className="btn danger" onClick={() => remove(current.id)}>delete for good</button>
                  <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>keep it</button>
                </>
              ) : (
                <button type="button" className="btn danger small push" onClick={() => setConfirm(true)}>delete</button>
              )}
              <span className="empty" role="status">{saved}</span>
              {failed && <p className="problem" role="alert">{failed}</p>}
            </div>
          </section>
        ) : (
          <p className="empty">pick an inquiry.</p>
        )}
      </div>
    </>
  );
}
