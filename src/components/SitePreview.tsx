'use client';

import { useLenis } from 'lenis/react';
import { useEffect, useRef, useState } from 'react';
import { ContentProvider } from '@/content/context';
import { themeCss } from '@/lib';
import type { FromPreview, Look, ToPreview } from '@/preview';
import { transition } from '@/transition';
import { About } from './About';
import { Contact } from './Contact';
import { FolderPage } from './FolderPage';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { Nav } from './Nav';
import { Providers } from './Providers';
import { Work } from './Work';

export function SitePreview() {
  const [state, setState] = useState<Omit<ToPreview, 'type'> | null>(null);

  useEffect(() => {
    if (window.parent === window) return; // opened on its own: there is no editor to show
    // everything rests in its finished state: an entrance on every keystroke would be noise
    transition.returning = true;
    const onMessage = (e: MessageEvent<ToPreview>) => {
      // the origin is the check that matters. iPhone Safari gives the wrong e.source for a message sent from a timer
      if (e.origin !== window.location.origin || e.data?.type !== 'knnys-preview') return;
      transition.returning = true;
      setState({ content: e.data.content, look: e.data.look });
    };
    // look, don't touch: links would leave the page and the form would send a real inquiry
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    window.addEventListener('message', onMessage);
    window.addEventListener('click', stop, true);
    window.addEventListener('submit', stop, true);
    window.parent.postMessage({ type: 'knnys-preview-ready' } satisfies FromPreview, window.location.origin);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('click', stop, true);
      window.removeEventListener('submit', stop, true);
    };
  }, []);

  if (!state) return null;
  const { content, look } = state;
  const folder = look.page !== 'home' && content.projects.some((p) => p.slug === look.page) ? look.page : null;
  return (
    <ContentProvider content={content}>
      <style>{themeCss(content.site.theme)}</style>
      <Providers>
        <Nav />
        <main className="is-preview">
          {folder ? <FolderPage key={folder} slug={folder} /> : (
            <>
              <Hero />
              <Work />
              <About />
              <Contact showSent={look.spot === 'expect'} />
              <Footer />
            </>
          )}
        </main>
        <Follow look={look} />
      </Providers>
    </ContentProvider>
  );
}

/* the smallest thing on the page that says this, so the words being typed are the words in view */
function findText(root: ParentNode, text: string) {
  const want = text.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (want.length < 3) return null;
  let hit: Element | null = null;
  for (const el of root.querySelectorAll('h1, h2, h3, p, b, small, span, a, li, label')) {
    if ((el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').includes(want) && (!hit || hit.contains(el))) hit = el;
  }
  return hit;
}

/* scrolls to what's being edited, only when that changes, so it never fights the owner's own scrolling */
function Follow({ look }: { look: Look }) {
  const lenis = useLenis();
  const at = useRef(look);
  at.current = look;
  useEffect(() => {
    const go = () => {
      const { spot, text } = at.current;
      const section = document.getElementById(spot === 'expect' ? 'contact' : spot);
      const el = (text && findText(section ?? document, text)) || section;
      let top = 0;
      if (el && spot !== 'top') {
        const r = el.getBoundingClientRect();
        // short things sit in the middle, tall ones start just under the menu
        top = r.top + window.scrollY - (r.height < window.innerHeight * 0.6 ? (window.innerHeight - r.height) / 2 : 70);
      }
      if (lenis) { lenis.resize(); lenis.scrollTo(Math.max(0, top), { immediate: true, force: true }); }
      else window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    };
    // once now, and once after fonts and photos have settled the page's height
    const timers = [30, 350].map((ms) => setTimeout(go, ms));
    return () => timers.forEach(clearTimeout);
  }, [look.n, lenis]);
  return null;
}
