'use client';

import { motion, useScroll, useTransform } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, type CSSProperties } from 'react';
import { useContent } from '@/content/context';
import { projectPath } from '@/content/site';
import { clamp, isSmall, prefersReducedMotion } from '@/lib';
import { useGrowClick } from './GrowProvider';
import type { Project } from '@/content/site';
import { AliasIcon, TextIcon } from './Icons';
import { SiteLink } from './SiteLink';
import { SiteImage, Wallpaper } from './SiteImage';

/* A project's cover photo sitting on the desktop like a picture file. Clicking it grows the window out of the photo. */
function ProjectShot({ project, index }: { project: Project; index: number }) {
  const art = useRef<HTMLSpanElement>(null);
  const open = useGrowClick(project.slug, 'icon', art);
  return (
    <Link className="icon shot" href={projectPath(project.slug)} style={{ '--i': index } as CSSProperties} onClick={open} aria-label={`open ${project.name}, ${project.photos.length} photos`}>
      <span className="icon-art shot-art" ref={art} data-grow-icon={project.slug}>
        <SiteImage src={project.cover} alt="" sizes="(max-width: 767px) 45vw, 220px" />
      </span>
      <span className="icon-label">{project.name}<small>{project.photos.length}</small></span>
    </Link>
  );
}

/* macOS Dock magnification: icons swell as the pointer passes over the row. Mouse and trackpad only. */
function useDock() {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current;
    if (!box || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const arts = Array.from(box.querySelectorAll<HTMLElement>('.icon-art'));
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
        const d = Math.min(1, Math.abs(x - (r.left + r.width / 2)) / 170);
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
    box.addEventListener('mousemove', move);
    box.addEventListener('mouseleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener('mousemove', move);
      box.removeEventListener('mouseleave', leave);
    };
  }, []);
  return row;
}

export function Hero() {
  const { about, projects, site } = useContent();
  const dock = useDock();
  const { scrollY } = useScroll();
  const drift = (rate: number) => (y: number) =>
    prefersReducedMotion() ? 0 : y * rate * (isSmall() ? 0.35 : 1);
  const wallY = useTransform(scrollY, drift(0.28));
  const titleY = useTransform(scrollY, drift(0.12));
  const wordOpacity = useTransform(scrollY, (y) =>
    typeof window === 'undefined' || prefersReducedMotion() ? 1 : clamp(1 - y / (window.innerHeight * 0.75), 0, 1),
  );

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
          <div className="shots">
            {projects.map((p, i) => (
              <ProjectShot key={p.slug} project={p} index={i} />
            ))}
          </div>
          <div className="desk-icons">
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
