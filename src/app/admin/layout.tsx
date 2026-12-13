import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getContentForAdmin } from '@/server/content';
import { adminReadable, themeCss } from '@/lib';
import './admin.css';

export async function generateMetadata(): Promise<Metadata> {
  const name = await getContentForAdmin().then((c) => c.content.site.name).catch(() => 'the archive');
  return {
    title: { absolute: `admin, ${name}`, template: `%s, ${name} admin` },
    robots: { index: false, follow: false, nocache: true },
  };
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  /* the admin wears the brand colors too, unless they're too hard to read (see adminReadable) */
  const theme = await getContentForAdmin().then((c) => c.content.site.theme).catch(() => null);
  const colors = theme && adminReadable(theme) ? themeCss(theme) : '';
  return (
    <div className="adm">
      {colors && <style href="admin-colors" precedence="high">{colors}</style>}
      {children}
    </div>
  );
}
