import type { Metadata } from 'next';
import Link from 'next/link';
import { ShootList } from '@/components/admin/Shoots';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'shoots' };

export default async function ShootsPage() {
  const { shoots, clients, invoices, payments } = await loadCrm();
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>shoots</h1>
          <p>every job from booked to delivered, next one first.</p>
        </div>
        {shoots.length > 0 && <Link className="btn" href="/admin/shoots/new">add a shoot</Link>}
      </div>
      <ShootList shoots={shoots} clients={clients} invoices={invoices} payments={payments} />
    </>
  );
}
