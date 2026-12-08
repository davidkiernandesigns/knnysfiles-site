import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getContentForAdmin } from '@/server/content';
import './admin.css';

export async function generateMetadata(): Promise<Metadata> {
  const name = await getContentForAdmin().then((c) => c.content.site.name).catch(() => 'the archive');
  return {
    title: { absolute: `admin, ${name}`, template: `%s, ${name} admin` },
    robots: { index: false, follow: false, nocache: true },
  };
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="adm">{children}</div>;
}
