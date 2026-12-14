import type { Metadata } from 'next';
import Link from 'next/link';
import { getContent } from '@/server/content';
import { themeCss } from '@/lib';

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getContent();
  return { title: { absolute: `page not found, ${site.name}` } };
}

export default async function NotFound() {
  const { site } = await getContent();
  return (
    <main className="legal-page">
      <style href="site-colors" precedence="high">{themeCss(site.theme)}</style>
      <article className="window legal-window">
        <div className="legal-body">
          <h1>file not found</h1>
          <p>that page isn&apos;t in the archive. it may have been moved or renamed.</p>
          <p><Link className="button" href="/">back to the archive</Link></p>
        </div>
      </article>
    </main>
  );
}
