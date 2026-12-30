import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { NewShoot, ShootDetail, type ShootDraft } from '@/components/admin/Shoots';
import { getContentForAdmin } from '@/server/content';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'shoot' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ inquiry?: string; client?: string }> };

export default async function ShootPage({ params, searchParams }: Props) {
  const [{ id }, ask, data, content] = await Promise.all([params, searchParams, loadCrm(), getContentForAdmin().then((c) => c.content).catch(() => null)]);
  const types = [...new Set([...(content?.projects.map((p) => p.name) ?? []), ...data.shoots.map((s) => s.type).filter(Boolean)])];

  if (id === 'new') {
    const from = data.inquiries.find((i) => i.id === Number(ask.inquiry));
    const already = from && data.shoots.find((s) => s.inquiry_id === from.id);
    if (already) redirect(`/admin/shoots/${already.id}`);
    const client = data.clients.find((c) => c.id === (from?.client_id ?? Number(ask.client)));
    const draft: ShootDraft = {
      client_id: client?.id ?? null, inquiry_id: from?.id ?? null, title: from ? `${from.name}, ${from.type}` : '', type: from?.type ?? '',
      shoot_date: from?.shoot_day ?? null, location: from?.location ?? '', notes: '',
      // a date typed as words ("sometime in june") can't be filled in, so it's shown instead
      asked: from ? [from.type, from.shoot_date, from.location].filter(Boolean).join(' · ') : undefined,
    };
    return (
      <>
        <div className="adm-head">
          <div>
            <Link className="back" href="/admin/shoots">← all shoots</Link>
            <h1>{from ? 'book this shoot' : 'new shoot'}</h1>
          </div>
        </div>
        <NewShoot draft={draft} clients={data.clients} types={types} />
      </>
    );
  }
  const shoot = data.shoots.find((s) => s.id === Number(id));
  if (!shoot) notFound();
  return <ShootDetail key={shoot.id} shoot={shoot} client={data.clients.find((c) => c.id === shoot.client_id) ?? null} clients={data.clients} invoices={data.invoices} payments={data.payments} types={types} />;
}
