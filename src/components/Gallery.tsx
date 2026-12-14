'use client';

import { useLenis } from 'lenis/react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Photo, Project } from '@/content/site';
import { useContent } from '@/content/context';
import { breakable } from '@/lib';
import { BackLink } from './GrowProvider';
import { Back, Forward } from './Icons';
import { useMenu } from './Providers';
import { SiteImage } from './SiteImage';
import { SiteLink } from './SiteLink';
import { PathBar, Sidebar, TitleBar } from './Window';

/* width / height. Photos saved from /admin carry their size; older ones are measured once they load. */
const ratioOf = (p: Photo) => (p.w && p.h ? p.w / p.h : 1.5);

function Shot({ photo, label, alt, sizes, onRatio, eager, first }: { photo: Photo; label?: boolean; alt?: string; sizes: string; onRatio?: (r: number) => void; eager?: boolean; first?: boolean }) {
  if (!photo.image) return <span className={`ph tone-${photo.tone}`}>{label ? photo.alt : ''}</span>;
  const measure = onRatio ? (img: HTMLImageElement) => img.naturalWidth && img.naturalHeight && onRatio(img.naturalWidth / img.naturalHeight) : undefined;
  return <SiteImage src={photo.image} alt={alt ?? (label ? photo.alt : '')} sizes={sizes} onLoad={measure} eager={eager} first={first} />;
}

/* Quick Look: a window over the grid with the whole photo, arrows, and the file details in the title bar. */
function QuickLook({ photos, index, dimensions, onIndex, onClose }: { photos: Photo[]; index: number; dimensions: string; onIndex: (i: number) => void; onClose: () => void }) {
  const total = photos.length;
  const photo = photos[index];
  const swipeStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const step = useCallback((d: number) => onIndex((index + d + total) % total), [index, onIndex, total]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, []);

  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && dialog.current) {
        // keep keyboard focus inside quick look while it is open
        const stops = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
        const first = stops[0];
        const last = stops[stops.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        else if (!dialog.current.contains(document.activeElement)) { event.preventDefault(); first?.focus(); }
        return;
      }
      if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'Escape' || event.key === ' ') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, step]);

  /* the photos either side load in the background so the arrows feel instant */
  const near = [index, (index + 1) % total, (index - 1 + total) % total];

  const swipeEnd = (event: PointerEvent) => {
    if (swipeStart.current === null) return;
    const dx = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
  };

  return (
    <motion.div ref={dialog} className="ql" role="dialog" aria-modal="true" aria-label={`${photo.file}, photo ${index + 1} of ${total}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
      <div className="ql-scrim" onClick={onClose} />
      <motion.div className="ql-window window" initial={{ scale: 0.94, y: 14 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 8 }} transition={{ duration: 0.24, ease: [0.22, 0.8, 0.24, 1] }}>
        <div className="title-bar">
          <div className="title-left">
            <div className="dots">
              <button ref={closeRef} type="button" aria-label="close photo" onClick={onClose} />
              <i /><i />
            </div>
            <span className="title">{photo.file}</span>
          </div>
          <span className="ql-meta">{[photo.date, photo.location, dimensions].filter((x) => x && !x.startsWith('[')).join(' · ')}</span>
        </div>
        <div
          className="ql-stage"
          onPointerDown={(e) => { if (e.pointerType !== 'mouse') swipeStart.current = e.clientX; }}
          onPointerUp={swipeEnd}
          onPointerCancel={() => { swipeStart.current = null; }}
        >
          {near.map((i) => (
            <div className={`ql-slide${i === index ? ' on' : ''}`} key={photos[i].file + i} aria-hidden={i !== index}>
              <Shot photo={photos[i]} label={i === index} sizes="(max-width: 767px) 100vw, 80vw" />
            </div>
          ))}
          <div className="slide-control">
            <button type="button" aria-label="previous photo" onClick={() => step(-1)}><Back /></button>
            <span aria-live="polite">{index + 1} of {total}</span>
            <button type="button" aria-label="next photo" onClick={() => step(1)}><Forward /></button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function Gallery({ project }: { project: Project }) {
  const { site } = useContent();
  const { photos, name, slug, description } = project;
  const total = photos.length;
  const { open: menuOpen } = useMenu();
  const lenis = useLenis();
  const [open, setOpen] = useState<number | null>(null);
  const [ratios, setRatios] = useState<Record<number, number>>({});

  const measured = useCallback((i: number, r: number) => {
    setRatios((m) => (Math.abs((m[i] ?? 0) - r) < 0.01 ? m : { ...m, [i]: r }));
  }, []);

  useEffect(() => {
    if (open === null) return;
    lenis?.stop();
    document.body.classList.add('locked');
    return () => {
      lenis?.start();
      document.body.classList.remove('locked');
    };
  }, [open, lenis]);

  useEffect(() => { if (menuOpen) setOpen(null); }, [menuOpen]);

  const close = useCallback(() => setOpen(null), []);
  const intro = description && !description.startsWith('[') ? description : '';

  return (
    <section className="project-stage">
      <h1 className="visually-hidden">{name}</h1>
      <div className="window">
        <TitleBar title={name} back />
        <div className="gallery">
          <Sidebar active={slug} />
          <div className="wall-pane">
            <header className="wall-head">
              <h2>{breakable(name)}</h2>
              <span>{total} {total === 1 ? 'photo' : 'photos'}</span>
              {intro && <p>{intro}</p>}
            </header>
            {total ? (
              <div className="wall">
                {photos.map((p, i) => {
                  const r = p.w && p.h ? ratioOf(p) : ratios[i] ?? ratioOf(p);
                  /* phones: tiles are small, so they ask for a smaller copy (portraits narrower still). quick look loads it full size */
                  return (
                    <button
                      key={p.file + i}
                      type="button"
                      className="tile"
                      style={{ '--r': r.toFixed(4), '--i': Math.min(i, 16) } as CSSProperties}
                      aria-label={`open photo ${i + 1} of ${total}${p.alt ? `: ${p.alt}` : ''}`}
                      onClick={() => setOpen(i)}
                    >
                      <span className="tile-box">
                        <Shot photo={p} alt={p.alt || `${name}, photo ${i + 1}`} eager={i < 4} first={i === 0} sizes={`(max-width: 767px) ${r > 1 ? 48 : 29}vw, (max-width: 1279px) 40vw, 30vw`} onRatio={p.w && p.h ? undefined : (x) => measured(i, x)} />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="wall-empty">no photos in this folder yet.</p>
            )}
          </div>
        </div>
        <PathBar status={`${total} items`}>
          <SiteLink href="/">{site.name}</SiteLink><b>›</b><BackLink>work</BackLink><b>›</b>{name}
        </PathBar>
      </div>
      <BackLink className="back-pill" aria-label="close folder, back to work"><Back />work</BackLink>
      <AnimatePresence>
        {open !== null && <QuickLook key="ql" photos={photos} index={open} dimensions={site.photoDimensions} onIndex={setOpen} onClose={close} />}
      </AnimatePresence>
    </section>
  );
}
