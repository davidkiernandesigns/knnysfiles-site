'use client';

import { motion, useScroll, useTransform } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, type CSSProperties } from 'react';
import { useContent } from '@/content/context';
import { projectPath } from '@/content/site';
import { breakable, clamp, isSmall, prefersReducedMotion, cropVars } from '@/lib';
import { useGrowClick } from './GrowProvider';
import type { Project } from '@/content/site';
import { AliasIcon, TextIcon } from './Icons';
import { SiteLink } from './SiteLink';
import { SiteImage, Wallpaper } from './SiteImage';

/* A project's cover photo sitting on the desktop like a picture file. Clicking it grows the window out of the photo. */
function ProjectShot({ project, index, featured }: { project: Project; index: number; featured?: boolean }) {
  const art = useRef<HTMLSpanElement>(null);
  const open = useGrowClick(project.slug, 'icon', art);
  const sizes = featured ? '(max-width: 767px) 92vw, 460px' : '(max-width: 767px) 30vw, 220px';
  return (
    <Link
      className={`icon shot${featured ? ' shot--featured shot--spotlight' : ''}`}
      href={projectPath(project.slug)}
      style={{ '--i': index } as CSSProperties}
      onClick={open}
      aria-label={`open ${project.name}, ${project.photos.length} photos${featured ? ', featured' : ''}`}
    >
      <span className="icon-art shot-art" ref={art} data-grow-icon={project.slug} style={cropVars(project.crop)}>
        <SiteImage src={project.cover} alt="" sizes={sizes} />
        {featured && <em className="shot-flag">featured</em>}
      </span>
      <span className="icon-label">{breakable(project.name)}<small>{project.photos.length}</small></span>
    </Link>
  );
}

/* macOS Dock magnification for the small desktop icons (about.txt, instagram): they swell as the pointer passes over
   their row. The project photos don't use it; only the photo under the pointer reacts. Mouse and trackpad only. */
function useDock() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = box.current;
    if (!root || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const cleanups = Array.from(root.querySelectorAll<HTMLElement>('[data-dock]')).map((row) => {
      const arts = Array.from(row.querySelectorAll<HTMLElement>('.icon-art'));
      const reach = Number(row.dataset.dock) || 170;
      let x: number | null = null;
      let frame = 0;
      const apply = () => {
        frame = 0;
        for (const art of arts) {
          if (x === null) {
            art.style.removeProperty('--dock');
            continue;
          }
          const r = art.getBoundingClientRect();
          const d = Math.min(1, Math.abs(x - (r.left + r.width / 2)) / reach);
          art.style.setProperty('--dock', (1 + 0.42 * (Math.cos(d * Math.PI) + 1) / 2).toFixed(3));
        }
      };
      const move = (e: MouseEvent) => {
        x = e.clientX;
        if (!frame) frame = requestAnimationFrame(apply);
      };
      const leave = () => {
        x = null;
        if (!frame) frame = requestAnimationFrame(apply);
      };
      row.addEventListener('mousemove', move);
      row.addEventListener('mouseleave', leave);
      return () => {
        cancelAnimationFrame(frame);
        row.removeEventListener('mousemove', move);
        row.removeEventListener('mouseleave', leave);
      };
    });
    return () => cleanups.forEach((fn) => fn());
  }, []);
  return box;
}

export function Hero() {
  const { about, projects, site } = useContent();
  const dock = useDock();
  /* the folder picked as featured in /admin sits alone as one big photo above the row of the others */
  const featured = projects.find((p) => p.slug && p.slug === site.featured);
  const ordered = featured ? projects.filter((p) => p !== featured) : projects;
  const { scrollY } = useScroll();
  const drift = (rate: number) => (y: number) =>
    prefersReducedMotion() ? 0 : y * rate * (isSmall() ? 0.35 : 1);
  const wallY = useTransform(scrollY, drift(0.28));
  const titleY = useTransform(scrollY, drift(0.12));
  const wordOpacity = useTransform(scrollY, (y) => {
    if (typeof window === 'undefined' || prefersReducedMotion() || !window.innerHeight) return 1;
    const o = clamp(1 - y / (window.innerHeight * 0.75), 0, 1);
    return Number.isFinite(o) ? o : 1; // never NaN, which also kept the server and client render from matching
  });

  return (
    <section className="hero" id="top">
      <motion.div className="hero-wall" style={{ y: wallY }}>
        <Wallpaper large={site.heroWallpaper} small={site.heroWallpaperSmall} />
      </motion.div>
      <motion.div className="hero-title" style={{ y: titleY }}>
        <div className="hero-head">
          <motion.div style={{ opacity: wordOpacity }}>
            <h1 className="wordmark">{site.name}</h1>
          </motion.div>
          <p className="hero-tag">{site.tagline}</p>
        </div>
        <div className="icons" ref={dock}>
          {featured && (
            <div className="shots shots--spotlight">
              <ProjectShot project={featured} index={0} featured />
            </div>
          )}
          <div className={`shots${featured ? ' shots--after-spotlight' : ''}`}>
            {ordered.map((p, i) => (
              <ProjectShot key={p.slug} project={p} index={featured ? i + 1 : i} />
            ))}
          </div>
          <div className="desk-icons" data-dock="120">
            <SiteLink className="icon" href="/#about" style={{ '--i': projects.length } as CSSProperties}>
              <span className="icon-art"><TextIcon /></span>
              <span className="icon-label">about.txt</span>
            </SiteLink>
            <a className="icon" href={about.instagramUrl} target="_blank" rel="noopener" style={{ '--i': projects.length + 1 } as CSSProperties}>
              <span className="icon-art"><AliasIcon /></span>
              <span className="icon-label">instagram</span>
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
