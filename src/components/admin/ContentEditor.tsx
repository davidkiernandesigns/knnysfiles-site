'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { defaultTheme, type Content, type Theme } from '@/content/site';
import { ColorField, ColorPreview, colorFields, Field, Picture, readability } from './fields';
import { FolderEditor, newUid, type EPhoto, type EProject } from './FolderEditor';
import { LivePreview, useAboveKeyboard } from './LivePreview';
import { SIGNED_OUT } from './send';
import { uploadImage } from './upload';
import { adminReadable, themeVars } from '@/lib';
import type { Look } from '@/preview';

/* The editor works on a copy of the content where every folder and photo has a temporary id, so photos can be dragged,
   selected and undone reliably. The ids never leave the browser: the server keeps only the fields it knows. */
type EContent = Omit<Content, 'projects'> & { projects: EProject[] };

/* ids from position, so the server render and the browser agree. new folders and photos get random ones. */
const withIds = (c: Content): EContent => ({
  ...c,
  projects: c.projects.map((p, i) => ({ ...p, uid: `f${i}`, photos: p.photos.map((x, j) => ({ ...x, uid: `f${i}p${j}` }) as EPhoto) })),
});
const strip = (c: EContent): Content => ({
  ...c,
  projects: c.projects.map(({ uid: _u, photos, ...p }) => ({ ...p, photos: photos.map(({ uid: _x, ...x }) => x) })),
});
const same = (a: EContent, b: EContent) => JSON.stringify(strip(a)) === JSON.stringify(strip(b));

const DRAFT = 'knnys-cms-draft';
type Draft = { at: number; content: Content };
const readDraft = (): Draft | null => {
  try {
    const raw = localStorage.getItem(DRAFT);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
};
const writeDraft = (content: Content | null) => {
  try {
    if (content) localStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), content }));
    else localStorage.removeItem(DRAFT);
  } catch {
    /* private window or storage full: the draft backup is a convenience only */
  }
};

/* instagram.com/knnysfiles → @knnysfiles */
const handleFrom = (url: string) => {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return '';
    const name = u.pathname.split('/').filter(Boolean)[0];
    return name && /^[A-Za-z0-9._]{1,30}$/.test(name) ? `@${name}` : '';
  } catch {
    return '';
  }
};

type Undo = { label: string; before: EContent; at: number };

export function ContentEditor({ initial, connected, uploads, canUndoSave }: { initial: Content; connected: boolean; uploads: boolean; canUndoSave: boolean }) {
  const [content, setContent] = useState<EContent>(() => withIds(initial));
  const [saved, setSaved] = useState<EContent>(content);
  const [status, setStatus] = useState<{ text: string; tone?: 'err' | 'ok'; link?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(content.projects[0]?.uid ?? null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [shortcut, setShortcut] = useState('');
  useEffect(() => setShortcut(/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘S' : 'ctrl S'), []);
  const [canUndo, setCanUndo] = useState(canUndoSave);
  const [sure, setSure] = useState(false); // "undo last save" asks once, because it changes the live site
  const [shown, setShown] = useState(true);
  const [full, setFull] = useState(false);
  const [look, setLook] = useState<Look>({ page: 'home', spot: 'top', n: 0 });
  const form = useRef<HTMLDivElement>(null);
  useAboveKeyboard(form, shown && !full);
  const contentRef = useRef(content);
  contentRef.current = content;

  const dirty = !same(content, saved);

  /* ---------- changes, with undo for anything that removes or overwrites ---------- */
  const change = useCallback((fn: (c: EContent) => EContent, undoLabel?: string) => {
    if (undoLabel) setUndo({ label: undoLabel, before: contentRef.current, at: Date.now() });
    setContent(fn);
    setStatus(null);
  }, []);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);

  /* ---------- draft backup in this browser, so a closed tab doesn't lose work ---------- */
  useEffect(() => {
    const d = readDraft();
    if (d && JSON.stringify(d.content) !== JSON.stringify(initial)) setDraft(d);
    else writeDraft(null);
  }, [initial]);

  useEffect(() => {
    if (draft) return; // don't overwrite a draft the owner hasn't decided about yet
    const t = setTimeout(() => writeDraft(dirty ? strip(content) : null), 600);
    return () => clearTimeout(t);
  }, [content, dirty, draft]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /* ---------- saving ---------- */
  const save = useCallback(async () => {
    if (saving || !connected) return;
    setSaving(true);
    setStatus(null);
    const response = await fetch('/api/admin/content', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(strip(contentRef.current)),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as { content?: Content; error?: string } | null;
    if (response?.ok && data?.content) {
      const next = withIds(data.content);
      // keep the same folder open after the ids are refreshed
      const openIndex = contentRef.current.projects.findIndex((p) => p.uid === open);
      setContent(next);
      setSaved(next);
      setOpen(openIndex >= 0 ? next.projects[openIndex]?.uid ?? null : null);
      setUndo(null);
      setCanUndo(true);
      setSure(false);
      writeDraft(null);
      setStatus({ text: 'saved. the site is updated.', tone: 'ok', link: true });
    } else {
      setStatus({ text: response?.status === 401 ? SIGNED_OUT : data?.error ?? 'could not save. check your connection and try again.', tone: 'err' });
    }
    setSaving(false);
  }, [connected, open, saving]);

  const undoSave = async () => {
    setSaving(true);
    setSure(false);
    const response = await fetch('/api/admin/content/restore', { method: 'POST' }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as { content?: Content; error?: string } | null;
    if (response?.ok && data?.content) {
      const next = withIds(data.content);
      setContent(next);
      setSaved(next);
      setOpen(next.projects[0]?.uid ?? null);
      setUndo(null);
      writeDraft(null);
      setStatus({ text: 'the last save is undone. the site is back to how it was.', tone: 'ok', link: true });
    } else setStatus({ text: response?.status === 401 ? SIGNED_OUT : data?.error ?? 'could not undo. check your connection and try again.', tone: 'err' });
    setSaving(false);
  };

  /* ---------- the preview: what it shows, and where it looks ---------- */
  // a new folder has no link until it's saved, so its temporary id stands in
  const draftPage = useMemo<Content>(() => {
    const c = strip(content);
    return { ...c, projects: c.projects.map((p, i) => ({ ...p, slug: p.slug || content.projects[i].uid, name: p.name || 'untitled' })) };
  }, [content]);
  const pageOf = (uid: string) => { const p = contentRef.current.projects.find((x) => x.uid === uid); return p ? p.slug || p.uid : 'home'; };
  const follow = (e: SyntheticEvent) => {
    const el = e.target as HTMLElement;
    const folder = el.closest<HTMLElement>('.folder-card');
    const text = (el as HTMLInputElement).type !== 'color' && el.matches('input, textarea') ? (el as HTMLInputElement).value : undefined;
    let next: Omit<Look, 'n'> | null = null;
    // the cover and its crop are seen on the home page, everything else about a folder on its own page
    if (folder) next = el.closest('.crop, .folder-actions') ? { page: 'home', spot: 'work' } : { page: pageOf(folder.id.slice(7)), spot: 'top', text: el.closest('.photo-panel, .bulk') ? undefined : text };
    else {
      const spot = el.closest<HTMLElement>('[data-see]')?.dataset.see;
      if (spot) next = { page: 'home', spot, text };
    }
    if (next) setLook((was) => (was.page === next.page && was.spot === next.spot && was.text === next.text ? was : { ...next, n: was.n + 1 }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty) save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dirty, save]);

  /* ---------- helpers ---------- */
  const setSite = <K extends keyof Content['site']>(key: K, value: Content['site'][K]) => change((c) => ({ ...c, site: { ...c.site, [key]: value } }));
  const setColor = (key: keyof Theme, value: string) => change((c) => ({ ...c, site: { ...c.site, theme: { ...c.site.theme, [key]: value } } }));
  const setAbout = <K extends keyof Content['about']>(key: K, value: Content['about'][K]) => change((c) => ({ ...c, about: { ...c.about, [key]: value } }));
  const updateFolder = (uid: string) => (fn: (p: EProject) => EProject, undoLabel?: string) =>
    change((c) => ({ ...c, projects: c.projects.map((p) => (p.uid === uid ? fn(p) : p)) }), undoLabel);

  /* sizes read off thumbnails for older photos: saved with the next change, never counted as one */
  const measure = (folder: string) => (uid: string, w: number, h: number) => {
    const fill = (c: EContent): EContent => ({
      ...c,
      projects: c.projects.map((p) => (p.uid !== folder ? p : { ...p, photos: p.photos.map((x) => (x.uid === uid && !(x.w && x.h) ? { ...x, w, h } : x)) })),
    });
    setContent(fill);
    setSaved(fill);
  };

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    try {
      await job();
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'that upload failed', tone: 'err' });
    }
    setBusy('');
  };

  const addFolder = () => {
    const uid = newUid();
    change((c) => ({
      ...c,
      projects: [...c.projects, { uid, slug: '', name: `new folder ${c.projects.length + 1}`, order: c.projects.length + 1, cover: c.projects[0]?.cover ?? '/assets/wedding.jpg', description: '', photos: [] }],
    }));
    setOpen(uid);
    setTimeout(() => document.getElementById(`folder-${uid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const movePhotos = (from: string) => (uids: string[], to: string) => {
    const ids = new Set(uids);
    const target = content.projects.find((p) => p.uid === to)?.name ?? 'the other folder';
    change((c) => {
      const moving = c.projects.find((p) => p.uid === from)?.photos.filter((x) => ids.has(x.uid)) ?? [];
      return {
        ...c,
        projects: c.projects.map((p) =>
          p.uid === from ? { ...p, photos: p.photos.filter((x) => !ids.has(x.uid)) } : p.uid === to ? { ...p, photos: [...p.photos, ...moving] } : p),
      };
    }, `moved ${uids.length} ${uids.length === 1 ? 'photo' : 'photos'} to ${target}`);
  };

  const { site, about, projects } = content;
  const missingAlt = projects.reduce((n, p) => n + p.photos.filter((x) => x.image && !x.alt.trim()).length, 0);
  const handle = handleFrom(about.instagramUrl);
  const handleMismatch = handle && about.instagramHandle.trim() && handle.toLowerCase() !== about.instagramHandle.trim().toLowerCase();
  const themeIsDefault = JSON.stringify(site.theme) === JSON.stringify(defaultTheme);
  const adminFollows = adminReadable(site.theme);

  /* the admin previews color changes as they're made. leaving the page or saving hands back to the saved colors */
  useEffect(() => {
    const root = document.documentElement;
    const vars = adminReadable(site.theme) ? themeVars(site.theme) : themeVars(defaultTheme);
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    return () => Object.keys(vars).forEach((k) => root.style.removeProperty(k));
  }, [site.theme]);

  return (
    <div className={`web${shown ? ' has-preview' : ''}${full ? ' is-full' : ''}`}>
      {shown && (
        <LivePreview
          content={draftPage} look={look} full={full} onFull={setFull} onHide={() => { setShown(false); setFull(false); }}
          pages={[{ value: 'home', label: 'home page' }, ...draftPage.projects.map((p) => ({ value: p.slug, label: p.name }))]}
          onPage={(page) => setLook((was) => ({ page, spot: 'top', n: was.n + 1 }))}
        />
      )}
      <div className="web-form" ref={form} onFocus={follow}>
      {!shown && <button type="button" className="btn ghost web-show" onClick={() => setShown(true)}>show the live preview</button>}
      {!uploads && <p className="note">photo uploads are off because there is no storage connected. you can still edit all the text, reorder folders and photos, and remove photos.</p>}
      {!connected && <p className="note">the database isn&apos;t connected here, so saving is turned off. on Cloudflare it connects through the DB binding.</p>}
      {draft && (
        <div className="note draft-note" role="status">
          <span>you have unsaved changes from {new Date(draft.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} that were never saved.</span>
          <span className="row-actions">
            <button type="button" className="btn small" onClick={() => { setContent(withIds(draft.content)); setDraft(null); }}>bring them back</button>
            <button type="button" className="btn ghost small" onClick={() => { writeDraft(null); setDraft(null); }}>discard</button>
          </span>
        </div>
      )}

      <nav className="cms-nav" aria-label="content sections">
        <a href="#site">site</a>
        <a href="#colors">colors</a>
        <a href="#about">about</a>
        <a href="#expect">after an inquiry</a>
        <a href="#folders">folders</a>
        <span className="cms-nav-folders">
          {projects.map((p) => (
            <a key={p.uid} href={`#folder-${p.uid}`} onClick={() => setOpen(p.uid)}>
              {p.name}
              {p.photos.some((x) => x.image && !x.alt.trim()) && <i className="dot" aria-label="has photos missing a description" />}
            </a>
          ))}
        </span>
      </nav>

      <section className="card" id="site" data-see="top" aria-labelledby="site-h">
        <h2 id="site-h">site</h2>
        <div className="fields">
          <Field label="name" hint="the big wordmark, the menu and the footer" value={site.name} onChange={(v) => setSite('name', v)} />
          <Field label="city" value={site.city} onChange={(v) => setSite('city', v)} />
          <Field label="tagline" hint="read aloud by screen readers on the home page, and shown on phones" value={site.tagline} onChange={(v) => setSite('tagline', v)} wide />
          <Field label="email" see="contact" inputMode="email" value={site.email} onChange={(v) => setSite('email', v)} />
          <Field label="short email" hint="used on phones, where the full one doesn't fit" inputMode="email" value={site.emailShort} onChange={(v) => setSite('emailShort', v)} />
          <Field label="intro above the inquiry form" see="contact" value={site.inquiryIntro} onChange={(v) => setSite('inquiryIntro', v)} wide area />
          <Field label="camera size" hint="shown with each photo when a visitor opens it, e.g. 6000 × 4000 px" value={site.photoDimensions} onChange={(v) => setSite('photoDimensions', v)} />
          <Field
            label="instagram link"
            hint="the instagram icon on the home page, the menu and the footer"
            inputMode="url"
            value={about.instagramUrl}
            onChange={(v) => {
              const next = handleFrom(v);
              const current = handleFrom(about.instagramUrl);
              change((c) => ({
                ...c,
                about: {
                  ...c.about,
                  instagramUrl: v,
                  // keep the handle in step with the link, unless it was set to something else on purpose
                  instagramHandle: next && (!c.about.instagramHandle.trim() || c.about.instagramHandle.trim().toLowerCase() === current.toLowerCase()) ? next : c.about.instagramHandle,
                },
              }));
            }}
          />
          <Field
            label="instagram handle"
            see="about"
            hint={handleMismatch
              ? <span className="warn-text">the link goes to {handle}, not {about.instagramHandle}. <button type="button" className="link" onClick={() => setAbout('instagramHandle', handle)}>use {handle}</button></span>
              : 'the link text, e.g. @knnysfiles'}
            value={about.instagramHandle}
            onChange={(v) => setAbout('instagramHandle', v)}
          />
        </div>
        <h3>home page photo</h3>
        <Picture
          src={site.heroWallpaperSmall.src}
          label="replace photo"
          busy={busy === 'hero'} off={!uploads}
          onFile={(file) =>
            run('hero', async () => {
              const [large, small] = [await uploadImage(file, 2560), await uploadImage(file, 1000)];
              change((c) => ({ ...c, site: { ...c.site, heroWallpaper: large, heroWallpaperSmall: small } }), 'replaced the home page photo');
            })
          }
        />
      </section>

      <section className="card" id="colors" data-see="top" aria-labelledby="colors-h">
        <div className="card-head">
          <h2 id="colors-h">colors</h2>
          <button type="button" className="btn ghost small" disabled={themeIsDefault}
            onClick={() => change((c) => ({ ...c, site: { ...c.site, theme: defaultTheme } }), 'reset the colors')}>reset to the original colors</button>
        </div>
        <p className="empty">four colors run the whole site and this admin. lighter and darker shades (panels, lines, small text) are mixed from them automatically.</p>
        {!adminFollows && <p className="note" role="status">the text color is too hard to read on this background, so the admin is keeping the original colors until that&apos;s fixed. the public site will use what you pick.</p>}
        <div className="colors">
          <div className="color-fields">
            {colorFields.map((f) => (
              <ColorField key={f.key} label={f.label} hint={f.hint} value={site.theme[f.key]} check={readability(site.theme, f.key)} onChange={(v) => setColor(f.key, v)} />
            ))}
          </div>
          <ColorPreview theme={site.theme} name={site.name} />
        </div>
      </section>

      <section className="card" id="about" data-see="about" aria-labelledby="about-h">
        <h2 id="about-h">about</h2>
        <div className="fields">
          <Field label="statement" hint="the big line in the about window" value={about.bioLead} onChange={(v) => setAbout('bioLead', v)} wide area />
          <Field label="bio" value={about.bioBody} onChange={(v) => setAbout('bioBody', v)} wide area />
          <Field label="portrait file name" hint="shown in the title bar above the portrait" value={about.portraitFile} onChange={(v) => setAbout('portraitFile', v)} />
          <Field label="portrait description" hint="read aloud by screen readers" value={about.portraitAlt} onChange={(v) => setAbout('portraitAlt', v)} />
        </div>
        <Picture
          src={about.portrait}
          label="replace portrait"
          busy={busy === 'portrait'} off={!uploads}
          onFile={(file) => run('portrait', async () => { const up = await uploadImage(file, 1600); change((c) => ({ ...c, about: { ...c.about, portrait: up.src } }), 'replaced the portrait'); })}
        />
      </section>

      <section className="card" id="expect" data-see="expect" aria-labelledby="expect-h">
        <div className="card-head">
          <div>
            <h2 id="expect-h">after an inquiry</h2>
            <p className="empty">shown on the thank-you screen once someone sends the book a shoot form. remove every step to hide it.</p>
          </div>
          <button type="button" className="btn ghost small" disabled={site.expect.steps.length >= 6}
            onClick={() => setSite('expect', { ...site.expect, steps: [...site.expect.steps, { title: '', text: '' }] })}>add a step</button>
        </div>
        <Field label="heading" value={site.expect.heading} onChange={(v) => setSite('expect', { ...site.expect, heading: v })} />
        <ol className="expect-steps">
          {site.expect.steps.map((step, i) => {
            const steps = site.expect.steps;
            const put = (next: typeof steps) => setSite('expect', { ...site.expect, steps: next });
            const swap = (j: number) => { const n = [...steps]; [n[i], n[j]] = [n[j], n[i]]; put(n); };
            return (
              <li key={i} className="expect-step">
                <span className="expect-num" aria-hidden="true">{i + 1}</span>
                <div className="expect-fields">
                  <Field label={`step ${i + 1}`} value={step.title} placeholder="the shoot" onChange={(v) => put(steps.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
                  <Field label="what happens" value={step.text} placeholder="we bring your vision to life." onChange={(v) => put(steps.map((x, j) => (j === i ? { ...x, text: v } : x)))} />
                </div>
                <span className="expect-ctl">
                  <button type="button" className="btn ghost small icon-btn" aria-label={`move step ${i + 1} up`} disabled={i === 0} onClick={() => swap(i - 1)}>↑</button>
                  <button type="button" className="btn ghost small icon-btn" aria-label={`move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => swap(i + 1)}>↓</button>
                  <button type="button" className="btn danger small" onClick={() => change((c) => ({ ...c, site: { ...c.site, expect: { ...c.site.expect, steps: c.site.expect.steps.filter((_, j) => j !== i) } } }), `removed step ${i + 1}`)}>remove</button>
                </span>
              </li>
            );
          })}
        </ol>
        {!site.expect.steps.length && <p className="empty">no steps, so the thank-you screen just says the inquiry was sent.</p>}
      </section>

      <div className="adm-head" id="folders">
        <div>
          <h2 className="folders-title">folders</h2>
          <p>{projects.length} folders · {projects.reduce((n, p) => n + p.photos.length, 0)} photos{missingAlt ? ` · ${missingAlt} need a description` : ''}</p>
        </div>
        <button type="button" className="btn ghost" onClick={addFolder}>add a folder</button>
      </div>

      <section className="card featured-card" data-see="top" aria-labelledby="featured-h">
        <h2 id="featured-h" className="visually-hidden">featured folder</h2>
        <div className="lab featured-pick">
          <label htmlFor="featured-folder">featured on the home page</label>
          <select id="featured-folder" value={site.featured} onChange={(e) => setSite('featured', e.target.value)}>
            <option value="">none</option>
            {projects.map((p) => (
              <option key={p.uid} value={p.slug} disabled={!p.slug}>{p.name}{p.slug ? '' : ' (save first)'}</option>
            ))}
          </select>
          <small className="hint">shown as one big photo above the other folders. the crop you set for that folder is used for it.</small>
        </div>
      </section>

      {projects.map((p, i) => (
        <FolderEditor
          key={p.uid}
          project={p}
          index={i}
          count={projects.length}
          folders={projects.map((f) => ({ uid: f.uid, name: f.name }))}
          uploads={uploads}
          open={open === p.uid}
          onToggle={() => setOpen(open === p.uid ? null : p.uid)}
          update={updateFolder(p.uid)}
          movePhotos={movePhotos(p.uid)}
          moveFolder={(dir) => change((c) => {
            const next = [...c.projects];
            const to = i + dir;
            if (to < 0 || to >= next.length) return c;
            next.splice(to, 0, next.splice(i, 1)[0]);
            return { ...c, projects: next };
          })}
          removeFolder={() => change((c) => ({ ...c, projects: c.projects.filter((x) => x.uid !== p.uid) }), `deleted the ${p.name} folder`)}
          measure={measure(p.uid)}
        />
      ))}

      </div>

      <div className="savebar">
        {undo ? (
          <span className="undo" role="status">
            {undo.label}.
            <button type="button" className="link" onClick={() => { setContent(undo.before); setUndo(null); }}>undo</button>
          </span>
        ) : (
          <span className={status?.tone === 'err' ? 'err' : status?.tone === 'ok' ? 'ok' : undefined} role="status">
            {status ? (
              <>
                {status.text}
                {status.link && <> <a className="link" href="/" target="_blank" rel="noopener">view the site ↗</a></>}
              </>
            ) : busy ? 'uploading…' : dirty ? 'unsaved changes' : missingAlt ? `all saved · ${missingAlt} photos need a description` : 'all saved'}
          </span>
        )}
        {canUndo && !dirty && !undo && connected && (sure ? (
          <span className="row-actions">
            <button type="button" className="btn small" disabled={saving} onClick={undoSave}>yes, put it back</button>
            <button type="button" className="btn ghost small" onClick={() => setSure(false)}>cancel</button>
          </span>
        ) : <button type="button" className="btn ghost" disabled={saving || Boolean(busy)} onClick={() => { setSure(true); setStatus({ text: 'this changes the live site to how it was before your last save.' }); }}>undo last save</button>)}
        <button type="button" className="btn" onClick={save} disabled={!dirty || !connected || saving || Boolean(busy)}>
          {saving ? 'saving…' : 'save changes'}
          {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
        </button>
      </div>
    </div>
  );
}
