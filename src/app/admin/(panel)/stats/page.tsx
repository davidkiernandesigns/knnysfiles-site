import type { Metadata } from 'next';
import Link from 'next/link';
import { Breakdown, TrafficPanel, type Kpi, type Tab } from '@/components/admin/Overview';
import { getStats } from '@/server/analytics';
import { getContentForAdmin } from '@/server/content';

export const metadata: Metadata = { title: 'stats' };

/* Stats answers one question: are people finding the site and asking to book? What needs Knny is on home. */

type Props = { searchParams: Promise<{ range?: string }> };

const ranges = [7, 30, 90];
const countryName = (() => {
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return (code: string) => names.of(code) ?? code;
  } catch {
    return (code: string) => code;
  }
})();

export default async function Stats({ searchParams }: Props) {
  const asked = Number((await searchParams).range);
  const days = ranges.includes(asked) ? asked : 30;
  const [stats, content] = await Promise.all([
    getStats(days).catch(() => null),
    getContentForAdmin().then((c) => c.content).catch(() => null),
  ]);

  const head = (
    <div className="adm-head ov-head">
      <div>
        <h1>stats</h1>
        <p>who finds the site, and what they look at.</p>
      </div>
      <div className="seg" role="group" aria-label="range">
        {ranges.map((r) => (
          <Link key={r} href={`/admin/stats?range=${r}`} aria-current={r === days ? 'true' : undefined}>{r} days</Link>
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

  return (
    <>
      {head}

      <div className="ov-main ov-main--one">
        <TrafficPanel kpis={kpis} series={stats.series} days={days} />
      </div>

      <div className="grid2">
        <Breakdown title="where visitors come from" tabs={where} />
        <Breakdown title="what they look at" tabs={what} />
      </div>
    </>
  );
}
