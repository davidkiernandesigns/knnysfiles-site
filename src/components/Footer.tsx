'use client';

import { motion, useScroll, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useContent } from '@/content/context';
import { isSmall, prefersReducedMotion } from '@/lib';
import { SiteLink } from './SiteLink';

/* Sizes the footer wordmark so it spans the full width whatever the site name is ("THE ARCHIVE", "the archive", …).
   The css guesses from the letter count so the first paint is close; this measures the real text and corrects it. */
function useFitWidth() {
  const word = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = word.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      const pad = parseFloat(getComputedStyle(box).paddingLeft) + parseFloat(getComputedStyle(box).paddingRight);
      const room = box.clientWidth - pad;
      el.style.fontSize = '100px';
      const natural = el.scrollWidth;
      if (natural > 0 && room > 0) el.style.fontSize = `${Math.floor((room / natural) * 99.6 * 100) / 100}px`; // a hair under, so rounding never pushes it past the edge
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return word;
}

export function Footer() {
  const { about, site } = useContent();
  const ref = useRef<HTMLElement>(null);
  const word = useFitWidth();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end end'] });
  /* the footer is off screen at 0, so it can start flat and match the server render */
  const y = useTransform(scrollYProgress, (rise) =>
    rise <= 0 || prefersReducedMotion() ? 0 : (1 - rise) * (isSmall() ? 26 : 90),
  );

  return (
    <footer className="footer" ref={ref}>
      <div className="foot-links">
        <nav aria-label="footer">
          <SiteLink href="/#work">work</SiteLink>
          <SiteLink href="/#about">about</SiteLink>
          <SiteLink href="/#contact">contact</SiteLink>
          <a href={about.instagramUrl} target="_blank" rel="noopener">{about.instagramHandle}</a>
          <SiteLink href="/privacy">privacy</SiteLink>
        </nav>
        <span>{site.email}</span>
      </div>
      <motion.p ref={word} className="foot-word" aria-hidden="true" style={{ y, ['--n' as string]: Math.max(site.name.length, 4) }}>{site.name}</motion.p>
      <p className="legal">© {new Date().getFullYear()} {site.name}</p>
    </footer>
  );
}
