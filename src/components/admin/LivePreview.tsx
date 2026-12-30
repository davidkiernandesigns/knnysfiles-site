'use client';

import { useEffect, useRef, useState } from 'react';
import type { Content } from '@/content/site';
import type { FromPreview, Look, ToPreview } from '@/preview';

const WIDTH = { computer: 1280, phone: 390 };

/* The real site beside the form, updating while you type. The page keeps running in its frame; each change is handed to it. */
export function LivePreview({ content, look, pages, onPage, full, onFull, onHide }: {
  content: Content; look: Look; pages: { value: string; label: string }[]; onPage: (page: string) => void;
  full: boolean; onFull: (on: boolean) => void; onHide: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<keyof typeof WIDTH>('computer');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [tries, setTries] = useState(0);
  const latest = useRef<ToPreview>({ type: 'knnys-preview', content, look });
  latest.current = { type: 'knnys-preview', content, look };
  const send = () => frame.current?.contentWindow?.postMessage(latest.current, window.location.origin);

  useEffect(() => { if (window.innerWidth <= 960) setSize('phone'); }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent<FromPreview>) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== 'knnys-preview-ready') return;
      setState('ready');
      send();
    };
    window.addEventListener('message', onMessage);
    const slow = setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), 15000);
    // set here rather than in the markup, so the page can't say it's ready before anyone is listening
    if (frame.current) frame.current.src = '/site-preview';
    return () => { window.removeEventListener('message', onMessage); clearTimeout(slow); };
  }, [tries]);

  useEffect(() => {
    if (state !== 'ready') return;
    const t = setTimeout(send, 80);
    return () => clearTimeout(t);
  }, [content, look, state]);

  /* the page is laid out at its real width, then scaled to fit the space there is */
  useEffect(() => {
    const box = stage.current;
    const el = frame.current;
    if (!box || !el) return;
    const fit = () => {
      const w = WIDTH[size];
      const s = Math.min(1, box.clientWidth / w);
      if (!s) return;
      Object.assign(el.style, { width: `${w}px`, height: `${box.clientHeight / s}px`, left: `${Math.max(0, (box.clientWidth - w * s) / 2)}px`, transform: `scale(${s})` });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, [size]);

  return (
    <section className="web-preview" aria-label="live preview">
      <header className="web-bar">
        <select aria-label="page to preview" value={look.page} onChange={(e) => onPage(e.target.value)}>
          {pages.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <div className="seg" role="group" aria-label="preview size">
          {(['computer', 'phone'] as const).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}>{s}</button>)}
        </div>
        <button type="button" className="btn ghost small" onClick={() => onFull(!full)}>{full ? 'back to editor' : 'full screen'}</button>
        {!full && <button type="button" className="btn ghost small icon-btn" aria-label="hide the preview" onClick={onHide}>×</button>}
      </header>
      <div className="web-stage" ref={stage}>
        <iframe ref={frame} title="your site with unsaved changes" tabIndex={-1} />
        {state !== 'ready' && (
          <p className="web-wait" role="status">
            {state === 'loading' ? 'opening your site…' : <>the preview didn&apos;t open. you can keep editing. <button type="button" className="link" onClick={() => { setState('loading'); setTries((n) => n + 1); }}>try again</button></>}
          </p>
        )}
      </div>
    </section>
  );
}

/* iPhones slide the whole page up to reach a field, which would carry the preview off screen. So on a phone the page stays
   put, the preview and the form share the space above the keyboard, and only the form scrolls. */
export function useAboveKeyboard(form: React.RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const v = window.visualViewport;
    const root = document.documentElement;
    if (!v || !on) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let placed = '';
    const clear = () => { root.removeAttribute('data-typing'); root.style.removeProperty('--vh'); root.style.removeProperty('--kb'); };
    const read = () => {
      if (window.innerWidth > 960 || v.scale > 1.01) return clear();
      if (v.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
      const el = document.activeElement as HTMLInputElement | null;
      const box = form.current;
      if (!box) return;
      const typing = Boolean(el && box.contains(el) && el.matches('input:not([type=checkbox], [type=range], [type=color], [type=file]), textarea') && v.height < window.screen.height * 0.65);
      root.style.setProperty('--vh', `${v.height}px`);
      root.style.setProperty('--kb', `${typing ? Math.max(0, root.clientHeight - v.height) : 0}px`);
      root.toggleAttribute('data-typing', typing);
      if (!typing || !el || el.closest('.photo-panel')) { placed = ''; return; }
      const b = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const key = `${el.id}${Math.round(v.height)}`;
      // a field taller than the space is lined up once, then left alone so it can be scrolled while typing
      if (r.height > b.height - 48 && placed === key) return;
      placed = key;
      if (r.top < b.top + 32 || r.bottom > b.bottom - 12) box.scrollBy(0, r.top - b.top - 36);
    };
    // safari doesn't always say when it has finished sliding, so look again shortly after
    const again = () => { read(); timers.forEach(clearTimeout); timers = [100, 350, 700].map((ms) => setTimeout(read, ms)); };
    again();
    v.addEventListener('resize', again);
    v.addEventListener('scroll', read);
    document.addEventListener('focusin', again);
    document.addEventListener('focusout', again);
    return () => {
      timers.forEach(clearTimeout);
      v.removeEventListener('resize', again);
      v.removeEventListener('scroll', read);
      document.removeEventListener('focusin', again);
      document.removeEventListener('focusout', again);
      clear();
    };
  }, [form, on]);
}
