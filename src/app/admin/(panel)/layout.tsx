import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/AdminNav';
import { isAdmin } from '@/server/auth';
import { getContentForAdmin } from '@/server/content';
import { listInquiries } from '@/server/inquiries';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const [fresh, name] = await Promise.all([
    listInquiries().catch(() => []).then((list) => list.filter((i) => i.status === 'new').length),
    getContentForAdmin().then((c) => c.content.site.name).catch(() => 'the archive'),
  ]);
  return (
    <>
      <AdminNav fresh={fresh} name={name} />
      <main className="adm-main">{children}</main>
    </>
  );
}
