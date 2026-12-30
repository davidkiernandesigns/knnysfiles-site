import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SitePreview } from '@/components/SitePreview';
import { isAdmin } from '@/server/auth';

/* The real site's sections, filled with what is being typed in the website editor. The draft never leaves the owner's
   browser: the editor hands it straight to this page. Owner only, framed only by this site, never cached (next.config.ts). */

export const metadata: Metadata = { title: 'preview', robots: { index: false, follow: false, nocache: true } };

export default async function SitePreviewPage() {
  if (!(await isAdmin())) notFound();
  return <SitePreview />;
}
