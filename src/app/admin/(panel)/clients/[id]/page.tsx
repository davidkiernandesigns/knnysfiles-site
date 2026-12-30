import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClientDetail } from '@/components/admin/Clients';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'client' };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, data] = await Promise.all([params, loadCrm()]);
  const client = data.clients.find((c) => c.id === Number(id));
  if (!client) notFound();
  return <ClientDetail key={client.id} client={client} data={data} />;
}
