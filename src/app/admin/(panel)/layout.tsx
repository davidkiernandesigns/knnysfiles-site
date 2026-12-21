import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/AdminNav';
import { isAdmin } from '@/server/auth';
import { getContentForAdmin } from '@/server/content';
import { listInquiries } from '@/server/inquiries';
import { listInvoices } from '@/server/invoices';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const today = new Date().toISOString().slice(0, 10);
  const [fresh, overdue, name] = await Promise.all([
    listInquiries().catch(() => []).then((list) => list.filter((i) => i.status === 'new').length),
    /* same rule as the invoices page: sent, past due, money still owed */
    listInvoices().catch(() => []).then((list) => list.filter((i) => i.status === 'sent' && i.dueDate < today && i.balance > 0).length),
    getContentForAdmin().then((c) => c.content.site.name).catch(() => 'the archive'),
  ]);
  return (
    <div className="adm-shell">
      <AdminNav fresh={fresh} overdue={overdue} name={name} />
      <main className="adm-main">{children}</main>
    </div>
  );
}
