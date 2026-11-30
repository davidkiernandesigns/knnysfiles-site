'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { uploadImage } from './upload';

/* The David Kiernan Designs tab: change requests, site health, the monthly report and the care plan.
   It only talks to this site (/api/admin/studio/*), which forwards to Studio OS with the site key. */

type Request = {
  id: string; created_at: string; title: string; details?: string | null; urgency: string;
  photos: string[]; status: string; reply?: string | null; done_at?: string | null;
};
type Site = { live_url?: string | null; staging_url?: string | null; domain?: string | null; domain_renews_on?: string | null; last_check_at?: string | null; last_status?: number | null };
type Plan = { name?: string | null; fee?: number; includes?: string[] };
type Summary = { requests?: Request[]; site?: Site; plan?: Plan; studio?: { replyTo?: string | null } };
type Totals = { visits: number; bookings: number; texts: number; prev?: { visits: number; bookings: number; texts: number } };
type Report = { totals?: Totals; summary?: string };

const STATUS: Record<string, string> = { received: 'received', in_progress: 'in progress', done: 'done', declined: 'declined' };
const URGENCY: Record<string, string> = { whenever: 'whenever', this_week: 'this week', asap: 'asap' };

/* links that came from Studio OS are only rendered when they are plain https addresses */
const isHttps = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(url);

const date = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : date(iso);
};

async function api<T>(path: string, init?: RequestInit) {
  const res = await fetch(path, { credentials: 'same-origin', ...init }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  return { status: res?.status ?? 0, ok: Boolean(res?.ok && data?.ok), data };
}

function Requests({ list }: { list: Request[] }) {
  if (!list.length) return <p className="empty">nothing yet. your requests and david&apos;s replies will show up here.</p>;
  return (
    <ul className="dk-reqs">
      {list.map((r) => (
        <li className="dk-req" key={r.id}>
          <div className="dk-req-top">
            <strong>{r.title}</strong>
            <span className={`pill dk-${r.status}`}>{STATUS[r.status] ?? r.status}</span>
          </div>
          <p className="dk-meta">
            sent {date(r.created_at)}
            {r.urgency !== 'whenever' ? ` · ${URGENCY[r.urgency] ?? r.urgency}` : ''}
            {r.status === 'done' && r.done_at ? ` · done ${date(r.done_at)}` : ''}
          </p>
          {r.details && <p className="dk-body">{r.details}</p>}
          {r.photos?.some(isHttps) && (
            <div className="dk-photos">
              {r.photos.filter(isHttps).map((p) => (
                <a key={p} href={p} target="_blank" rel="noopener" className="dk-thumb"><img src={`${p}?w=320`} alt="" /></a>
              ))}
            </div>
          )}
          {r.reply && <p className="dk-reply"><span>david: </span>{r.reply}</p>}
        </li>
      ))}
    </ul>
  );
}

function Health({ site }: { site: Site }) {
  const up = Boolean(site.last_status && site.last_status < 400);
  const rows: [string, React.ReactNode][] = [
    ['status', site.last_check_at
      ? <span className={up ? 'dk-up' : 'dk-down'}>{up ? 'online' : 'not responding'} · checked {ago(site.last_check_at)}</span>
      : 'checking starts soon'],
    ['address', site.live_url || site.staging_url || '—'],
  ];
  if (site.domain) rows.push(['domain', site.domain]);
  if (site.domain_renews_on) rows.push(['domain renews', date(site.domain_renews_on)]);
  return (
    <>
      <dl className="dk-dl">{rows.map(([k, v]) => [<dt key={`${k}t`}>{k}</dt>, <dd key={`${k}d`}>{v}</dd>])}</dl>
      {!up && site.last_check_at && <p className="empty">david gets an alert automatically when the site stops responding.</p>}
    </>
  );
}

function PlanCard({ plan, replyTo }: { plan: Plan; replyTo?: string | null }) {
  if (!plan.name) return <p className="empty">no care plan on file.</p>;
  return (
    <>
      <p className="dk-plan"><strong>{plan.name}</strong> <span className="pill dk-done">{plan.fee && plan.fee > 0 ? `$${plan.fee}/mo` : 'free'}</span></p>
      {plan.includes && plan.includes.length > 0 && <ul className="dk-incl">{plan.includes.map((x) => <li key={x}>{x}</li>)}</ul>}
      {replyTo && /^[^\s@<>"]+@[^\s@<>"]+$/.test(replyTo) && <p className="empty">questions? <a className="dk-link" href={`mailto:${replyTo}`}>email david</a></p>}
    </>
  );
}

function MonthReport() {
  const [report, setReport] = useState<Report | null | 'loading'>('loading');
  useEffect(() => {
    api<Report>('/api/admin/studio/report').then((r) => setReport(r.data?.totals ? r.data : null));
  }, []);
  if (report === 'loading') return <p className="empty">putting your numbers together…</p>;
  if (!report?.totals) return <p className="empty">your monthly numbers show up here once the overview has visitors.</p>;
  const t = report.totals;
  const p = t.prev ?? { visits: 0, bookings: 0, texts: 0 };
  const tile = (n: number, k: string, prev: number) => (
    <div className="tile" key={k}>
      <span>{k}{prev ? ` · ${n >= prev ? 'up' : 'down'} from ${prev}` : ''}</span>
      <b>{n}</b>
    </div>
  );
  return (
    <>
      <div className="tiles dk-tiles">{tile(t.bookings, 'inquiries', p.bookings)}{tile(t.visits, 'visitors', p.visits)}{tile(t.texts, 'link clicks', p.texts)}</div>
      {report.summary && <p className="dk-summary">{report.summary}</p>}
      <p className="empty">month to date.</p>
    </>
  );
}

export function StudioBoard({ uploads }: { uploads: boolean }) {
  const [state, setState] = useState<'loading' | 'off' | 'down' | 'ready'>('loading');
  const [summary, setSummary] = useState<Summary>({});
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [urgency, setUrgency] = useState('whenever');
  const [photos, setPhotos] = useState<{ id: string; src: string }[]>([]);
  const [busy, setBusy] = useState<'' | 'photo' | 'send'>('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    const r = await api<Summary>('/api/admin/studio/summary');
    if (r.status === 401) return location.reload();
    if (!r.ok) return setState(r.data?.error === 'not_connected' ? 'off' : 'down');
    setSummary(r.data ?? {});
    setState('ready');
  }, []);

  useEffect(() => { load(); }, [load]);

  const addPhoto = async (file: File) => {
    setBusy('photo');
    setError('');
    try {
      const up = await uploadImage(file, 2000, true);
      const id = /\/media\/([a-f0-9-]{36})\.jpg$/.exec(up.src)?.[1];
      if (!id) throw new Error("that photo didn't upload. try again.");
      setPhotos((list) => [...list, { id, src: up.src }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "that photo didn't upload. try again.");
    }
    setBusy('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) return setError('say what should change.');
    setBusy('send');
    const r = await api('/api/admin/studio/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: title.trim(), details: details.trim(), urgency, photos: photos.map((p) => p.id) }),
    });
    setBusy('');
    if (r.status === 401) return location.reload();
    if (!r.ok) return setError("that didn't send. check your connection and try again.");
    setTitle('');
    setDetails('');
    setUrgency('whenever');
    setPhotos([]);
    setSent(true);
    setTimeout(() => setSent(false), 8000);
    load();
  };

  if (state === 'loading') return <p className="empty" role="status">loading…</p>;
  if (state === 'off') return <p className="note">this tab isn&apos;t connected yet. david will switch it on.</p>;
  if (state === 'down') return <p className="note">couldn&apos;t reach david kiernan designs right now. try again in a minute.</p>;

  return (
    <div className="dk-board">
      <section className="card" aria-labelledby="dk-req-title">
        <h2 id="dk-req-title">request a change</h2>
        <form className="dk-form" onSubmit={submit}>
          <label className="lab">
            what should change?
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required placeholder="e.g. add the new graduation set" />
          </label>
          <label className="lab">
            details (optional)
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={4000} placeholder="anything that helps: exact wording, where on the site, which photos…" />
          </label>
          <fieldset className="dk-urgency">
            <legend>how soon?</legend>
            {Object.entries(URGENCY).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="dk-urgency" value={value} checked={urgency === value} onChange={() => setUrgency(value)} /> {label}
              </label>
            ))}
          </fieldset>
          <div className="dk-field">
            <span>photos (optional, up to 8)</span>
            {photos.length > 0 && (
              <div className="dk-photos">
                {photos.map((p, i) => (
                  <div className="dk-thumb" key={p.id}>
                    <img src={`${p.src}?w=320`} alt="" />
                    <button type="button" className="dk-x" aria-label="remove photo" onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}
              </div>
            )}
            {photos.length < 8 && (
              <label className="btn ghost small dk-add">
                {busy === 'photo' ? 'uploading…' : 'add photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={Boolean(busy) || !uploads}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addPhoto(f); }} />
              </label>
            )}
          </div>
          {error && <p className="dk-err" role="alert">{error}</p>}
          <div><button className="btn" type="submit" disabled={Boolean(busy)}>{busy === 'send' ? 'sending…' : 'send to david'}</button></div>
          {sent && <p className="dk-sent" role="status">sent. david will update it here.</p>}
        </form>
      </section>

      <section className="card" aria-labelledby="dk-list-title">
        <h2 id="dk-list-title">your requests</h2>
        <Requests list={summary.requests ?? []} />
      </section>

      <section className="card" aria-labelledby="dk-month-title">
        <h2 id="dk-month-title">this month</h2>
        <MonthReport />
      </section>

      <div className="grid2">
        <section className="card" aria-labelledby="dk-health-title"><h2 id="dk-health-title">your site</h2><Health site={summary.site ?? {}} /></section>
        <section className="card" aria-labelledby="dk-plan-title"><h2 id="dk-plan-title">your plan</h2><PlanCard plan={summary.plan ?? {}} replyTo={summary.studio?.replyTo} /></section>
      </div>
    </div>
  );
}
