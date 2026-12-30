import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Attention, TodoCard } from '@/components/admin/parts';
import { attention, daysBetween, dollars, openTodos, owedLines, todayHere } from '@/content/crm';
import { forgetOldVisits, recentVisitors } from '@/server/analytics';
import { getContentForAdmin } from '@/server/content';
import { loadCrm } from '@/server/crm';
import { getDb } from '@/server/db';

export const metadata: Metadata = { title: 'home' };

/* Home answers one question: what needs doing? Knny's own list, then everything due from the rest of the admin. */

type Props = { searchParams: Promise<{ range?: string }> };

export default async function Home({ searchParams }: Props) {
  // visitor numbers used to live here: links to a range still open them
  const { range } = await searchParams;
  if (range) redirect(`/admin/stats?range=${encodeURIComponent(range)}`);
  if (!(await getDb().catch(() => null))) {
    return (
      <>
        <div className="adm-head"><h1>home</h1></div>
        <p className="note">the database isn&apos;t connected, so there is nothing to show yet. on cloudflare it connects through the DB binding in wrangler.jsonc.</p>
      </>
    );
  }
  const [data, content, visitors] = await Promise.all([
    loadCrm(),
    getContentForAdmin().then((c) => c.content).catch(() => null),
    recentVisitors().catch(() => 0),
    forgetOldVisits().catch(() => {}),
  ]);
  const today = todayHere();
  const missingAlt = content ? content.projects.reduce((n, p) => n + p.photos.filter((x) => x.image && !x.alt.trim()).length, 0) : 0;
  const items = attention(data, today, missingAlt);
  const now = items.filter((i) => i.group === 'now');
  const soon = items.filter((i) => i.group === 'soon');
  const later = items.filter((i) => i.group === 'later');
  const mine = openTodos(data.todos);
  const mineDue = mine.filter((t) => t.due && daysBetween(t.due, today) <= 0).length;
  const count = now.length + mineDue;

  const owed = owedLines(data, today).reduce((n, l) => n + l.amount, 0);
  const month = today.slice(0, 7);
  const cameIn = data.payments.reduce((n, p) => n + (p.kind === 'in' && p.date.startsWith(month) ? p.amount : 0), 0);
  const upcoming = data.shoots.filter((s) => s.status === 'booked' && s.shoot_date && s.shoot_date >= today).length;
  const day = new Date(`${today}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).toLowerCase();

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>home</h1>
          <p>{day} · {count ? `${count} ${count === 1 ? 'thing needs' : 'things need'} you today` : 'nothing is waiting on you'}</p>
        </div>
        <Link className="btn" href="/admin/shoots/new">add a shoot</Link>
      </div>

      <div className="glance">
        <Link href="/admin/shoots"><span>shoots coming up</span><b>{upcoming}</b></Link>
        <Link href="/admin/money"><span>still owed to you</span><b>{dollars(owed)}</b></Link>
        <Link href="/admin/money"><span>came in this month</span><b>{dollars(cameIn)}</b></Link>
        <Link href="/admin/stats"><span>visitors, 30 days</span><b>{visitors.toLocaleString('en-US')}</b></Link>
      </div>

      <div className="home-cols">
        <div className="stack">
          <Attention title="do first" tone="now" items={now} empty="all clear. new inquiries, late steps and overdue invoices show up here." />
          <Attention title="soon" tone="soon" items={soon} />
          <Attention title="coming up" tone="later" items={later} />
        </div>
        <TodoCard todos={[...mine, ...data.todos.filter((t) => t.done_at)]} />
      </div>
    </>
  );
}
