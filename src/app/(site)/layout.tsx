import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { Nav } from '@/components/Nav';
import { Tracker } from '@/components/Tracker';
import { ContentProvider } from '@/content/context';
import { getContent } from '@/server/content';

export async function generateViewport(): Promise<Viewport> {
  const { site } = await getContent();
  return { themeColor: site.theme.background, viewportFit: 'cover' };
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const content = await getContent();
  const { theme } = content.site;
  /* the colors picked in /admin. they are checked as #rrggbb when saved, so they are safe to drop into css */
  const colors = `html:root{--black:${theme.background};--oat:${theme.text};--mocha:${theme.highlight};--accent:${theme.accent}}`;
  return (
    <ContentProvider content={content}>
      <style href="site-colors" precedence="high">{colors}</style>
      <Providers>
        <Nav />
        {children}
        <Tracker />
      </Providers>
    </ContentProvider>
  );
}
