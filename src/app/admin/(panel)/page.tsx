import type { Metadata } from 'next';
import Link from 'next/link';
import { Breakdown, TrafficPanel, type Kpi, type Tab } from '@/components/admin/Overview';
import { getStats } from '@/server/analytics';
import { getContentForAdmin } from '@/server/content';
import { listInquiries } from '@/server/inquiries';
import { listInvoices } from '@/server/invoices';

export const metadata: Metadata = { title: 'overview' };

/* The overview answers one question: are people finding the site and asking to book, and does anything need me?
   Problems sit at the top as noun + number + action; everything else reports quietly. */

type Props = { searchParams: Promise<{ range?: string }> };

const ranges = [7, 30, 90];
const DAY = 86_400_000;
const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 60) return `${Math.max(1, m)}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  const d = Math.round(m / 1440);
  return d < 60 ? `${d}d` : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
const countryName = (() => {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return (code: string) => names.of(code) ?? code;
  } catch {
    return (code: string) => code;
  }
})();

export default async function Overview({ searchParams }: Props) {
  const asked = Number((await searchParams).range);
  const days = ranges.includes(asked) ? asked : 30;
  const today = new Date().toISOString().slice(0, 10);
  const [stats, inquiries, invoices, content] = await Promise.all([
    getStats(days).catch(() => null),
    listInquiries().catch(() => []),
    listInvoices().catch(() => []),
    getContentForAdmin().then((c) => c.content).catch(() => null),
  ]);

  const head = (
    <div className="adm-head ov-head">
      <h1>overview</h1>
      <div className="seg" role="group" aria-label="range">
        {ranges.map((r) => (
          <Link key={r} href={`/admin?range=${r}`} aria-current={r === days ? 'true' : undefined}>{r} days</Link>
        ))}
      </div>
    </div>
  );

  if (!stats) {
    return (
      <>
        {head}
        <p className="note">the database isn&apos;t connected, so there is nothing to show yet. on cloudflare it connects through the DB binding in wrangler.jsonc.</p>
      </>
    );
  }

  /* what needs Knny: only shown when it's true */
  const waiting = inquiries.filter((i) => i.status === 'new' && Date.now() - i.created_at > 2 * DAY).sort((a, b) => a.created_at - b.created_at);
  const overdue = invoices.filter((i) => i.status === 'sent' && i.dueDate < today && i.balance > 0);
  const missingAlt = content ? content.projects.reduce((n, p) => n + p.photos.filter((x) => x.image && !x.alt.trim()).length, 0) : 0;
  const attention = [
    waiting.length && {
      key: 'waiting', n: String(waiting.length), noun: waiting.length === 1 ? 'inquiry waiting 2+ days' : 'inquiries waiting 2+ days',
      action: 'reply', href: `/admin/inquiries?id=${waiting[0].id}`,
    },
    overdue.length && {
      key: 'overdue', n: money(overdue.reduce((a, i) => a + i.balance, 0)), noun: overdue.length === 1 ? 'overdue on 1 invoice' : `overdue on ${overdue.length} invoices`,
      action: 'open invoices', href: '/admin/invoices',
    },
    missingAlt && {
      key: 'alt', n: String(missingAlt), noun: missingAlt === 1 ? 'photo without a description' : 'photos without a description',
      action: 'describe', href: '/admin/content#folders',
    },
  ].filter(Boolean) as { key: string; n: string; noun: string; action: string; href: string }[];

  const privacy = 'no cookies. a visitor is counted once a day, and your own visits while signed in are left out.';
  const kpis: Kpi[] = [
    { key: 'visitors', label: 'visitors', value: stats.visitors, prev: stats.prev.visitors, base: stats.prev.visitors, tip: privacy },
    { key: 'views', label: 'page views', value: stats.views, prev: stats.prev.views, base: stats.prev.views, tip: 'every page opened, including repeat visits.' },
    { key: 'inquiries', label: 'inquiries', value: stats.inquiries, prev: stats.prev.inquiries, base: stats.prev.inquiries, tip: 'book a shoot forms sent. deleted inquiries stop counting.' },
    /* a rate built on a handful of inquiries swings wildly, so its change only shows on a real base (5+ inquiries, 20+ visitors) */
    { key: 'rate', label: 'inquiry rate', value: stats.rate, prev: stats.prev.rate, base: stats.prev.visitors >= 20 && stats.prev.inquiries >= 5 ? 5 : 0, tip: 'inquiries for every 100 visitors.' },
  ];

  const folderName = new Map((content?.projects ?? []).map((p) => [p.slug, p.name]));
  const where: Tab[] = [
    { id: 'sources', label: 'sources', unit: 'visitors', rows: stats.sources.map((s) => ({ name: String(s.name), n: Number(s.visitors) })), empty: 'sources appear after the first visits.' },
    {
      id: 'campaigns', label: 'campaigns', unit: 'visitors', empty: 'tag a link with ?utm_source=…&utm_campaign=… to see it here.',
      rows: stats.campaigns.map((c) => ({ name: String(c.name), n: Number(c.visitors), extra: [c.source, c.medium].filter(Boolean).join(' / ') })),
    },
    { id: 'countries', label: 'countries', unit: 'visitors', rows: stats.countries.map((c) => ({ name: countryName(String(c.name)), n: Number(c.visitors) })), empty: 'countries appear after the first visits.' },
    { id: 'devices', label: 'devices', unit: 'visitors', rows: stats.devices.map((d) => ({ name: String(d.name), n: Number(d.visitors) })), empty: 'devices appear after the first visits.' },
  ];
  const what: Tab[] = [
    { id: 'folders', label: 'folders', unit: 'opens', rows: stats.folders.map((f) => ({ name: folderName.get(f.name) ?? f.name, n: f.views })), empty: 'folder opens appear here.' },
    { id: 'pages', label: 'pages', unit: 'views', rows: stats.pages.map((p) => ({ name: String(p.path), n: Number(p.views) })), empty: 'page views appear here.' },
    { id: 'clicks', label: 'link clicks', unit: 'clicks', rows: stats.clicks.map((c) => ({ name: String(c.name), n: Number(c.n) })), empty: 'instagram and email clicks appear here.' },
  ];

  const recent = inquiries.slice(0, 6);

  return (
    <>
      {head}

      {attention.length > 0 && (
        <ul className="attn" aria-label="needs you">
          {attention.map((a) => (
            <li key={a.key} className={`attn-item attn-item--${a.key}`}>
              <i className="attn-mark" aria-hidden="true" />
              <span><b>{a.n}</b> {a.noun}</span>
              <Link className="btn ghost small attn-go" href={a.href}>{a.action}</Link>
            </li>
          ))}
        </ul>
      )}

      <div className="ov-main">
        <TrafficPanel kpis={kpis} series={stats.series} days={days} />

        <section className="card recent" aria-label="latest inquiries">
          <div className="bd-head">
            <h2 className="panel-title">latest inquiries</h2>
            <Link className="link-quiet" href="/admin/inquiries">all</Link>
          </div>
          {recent.length ? (
            <ul className="recent-list">
              {recent.map((i) => (
                <li key={i.id}>
                  <Link className="recent-row" href={`/admin/inquiries?id=${i.id}`}>
                    <span className="avatar" aria-hidden="true">{initials(i.name)}</span>
                    <span className="recent-who">
                      <b>{i.name}</b>
                      <small>{[i.type, i.shoot_date].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="recent-side">
                      <span className={`pill ${i.status}`}>{i.status}</span>
                      <small title={new Date(i.created_at).toLocaleString('en-US')}>{ago(i.created_at)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bd-empty">inquiries from the book a shoot form land here.</p>
          )}
        </section>
      </div>

      <div className="grid2">
        <Breakdown title="where visitors come from" tabs={where} />
        <Breakdown title="what they look at" tabs={what} />
      </div>
    </>
  );
}
