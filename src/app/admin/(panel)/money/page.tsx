import type { Metadata } from 'next';
import { MoneyBoard } from '@/components/admin/Money';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'money' };

export default async function MoneyPage() {
  return <MoneyBoard data={await loadCrm()} />;
}
