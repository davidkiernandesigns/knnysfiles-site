import type { Metadata } from 'next';
import { ClientList } from '@/components/admin/Clients';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'clients' };

export default async function ClientsPage() {
  return <ClientList data={await loadCrm()} />;
}
