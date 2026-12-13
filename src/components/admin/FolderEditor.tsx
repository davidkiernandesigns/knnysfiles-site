'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from 'react';
import type { Photo, Project, Tone } from '@/content/site';
import { CropEditor } from './CropEditor';
import { Field, Picture, thumb } from './fields';
import { fingerprint, uploadImage } from './upload';

export type EPhoto = Photo & { uid: string };
export type EProject = Omit<Project, 'photos'> & { uid: string; photos: EPhoto[] };

const tones: Tone[] = ['mocha', 'taupe', 'umber', 'stone'];
const IMAGE = /^image\/(jpeg|png|webp)$/;
export const newUid = () => Math.random().toString(36).slice(2, 10);
const needsAlt = (p: EPhoto) => Boolean(p.image) && !p.alt.trim();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Props = {
  project: EProject;
  index: number;
  count: number;
  folders: { uid: string; name: string }[];
  uploads: boolean;
  open: boolean;
  onToggle: () => void;
  update: (fn: (p: EProject) => EProject, undo?: string) => void;
  movePhotos: (uids: string[], toFolder: string) => void;
  moveFolder: (dir: -1 | 1) => void;
  removeFolder: () => void;
  measure: (uid: string, w: number, h: number) => void;
};

type Progress = { done: number; total: number; skipped: string[]; failed: string[] };

export function FolderEditor({ project, index, count, folders, uploads, open, onToggle, update, movePhotos, moveFolder, removeFolder, measure }: Props) {
  const { photos } = project;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [bulk, setBulk] = useState({ date: '', location: '', blanksOnly: true });
  const [dragUid, setDragUid] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const justDragged = useRef(false);

  const missing = photos.filter(needsAlt).length;
  const shown = onlyMissing ? photos.filter(needsAlt) : photos;
  const focused = photos.find((p) => p.uid === focus) ?? null;
  const focusIndex = focused ? photos.indexOf(focused) : -1;
  const uploading = Boolean(progress && progress.done < progress.total);

  // drop selections that no longer exist (removed or moved away)
  useEffect(() => {
    setSelected((s) => {
      const live = new Set(photos.map((p) => p.uid));
      const next = new Set([...s].filter((u) => live.has(u)));
      return next.size === s.size ? s : next;
    });
    if (focus && !photos.some((p) => p.uid === focus)) setFocus(null);
  }, [photos, focus]);

  const setPhoto = useCallback((uid: string, patch: Partial<Photo>) =>
    update((p) => ({ ...p, photos: p.photos.map((x) => (x.uid === uid ? { ...x, ...patch } : x)) })), [update]);

  const removePhotos = (uids: string[]) => {
    const drop = new Set(uids);
    update((p) => ({ ...p, photos: p.photos.filter((x) => !drop.has(x.uid)) }), `removed ${plural(uids.length, 'photo')} from ${project.name}`);
    setSelected(new Set());
  };

  const reorder = (uid: string, to: number) =>
    update((p) => {
      const from = p.photos.findIndex((x) => x.uid === uid);
      if (from < 0 || to < 0 || to >= p.photos.length || from === to) return p;
      const next = [...p.photos];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return { ...p, photos: next };
    });

  /* ---------- drag to reorder: the whole tile with a mouse, the grip on touch screens ---------- */
  const drag = useRef<{ uid: string; x: number; y: number; active: boolean; id: number } | null>(null);

  const onTilePointerDown = (e: PointerEvent<HTMLElement>, uid: string) => {
    const grip = (e.target as HTMLElement).closest('.tile-grip');
    if (e.button !== 0 || (e.pointerType !== 'mouse' && !grip) || onlyMissing) return;
    if ((e.target as HTMLElement).closest('.tile-check')) return;
    drag.current = { uid, x: e.clientX, y: e.clientY, active: Boolean(grip), id: e.pointerId };
    if (grip) {
      e.preventDefault();
      setDragUid(uid);
    }
  };

  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.active = true;
        setDragUid(d.uid);
      }
      e.preventDefault();
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-tile]');
      if (!over || !grid.current?.contains(over) || over.dataset.tile === d.uid) return;
      reorder(d.uid, Number(over.dataset.index));
    };
    const up = (e: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      if (d.active) {
        justDragged.current = true;
        setTimeout(() => { justDragged.current = false; }, 0);
      }
      drag.current = null;
      setDragUid(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  /* ---------- selection ---------- */
  const lastClicked = useRef<string | null>(null);
  const toggle = (uid: string, range: boolean) => {
    setSelected((s) => {
      const next = new Set(s);
      if (range && lastClicked.current) {
        const a = shown.findIndex((p) => p.uid === lastClicked.current);
        const b = shown.findIndex((p) => p.uid === uid);
        if (a >= 0 && b >= 0) {
          shown.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((p) => next.add(p.uid));
          return next;
        }
      }
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
    lastClicked.current = uid;
  };
  const allSelected = shown.length > 0 && shown.every((p) => selected.has(p.uid));

  /* ---------- details for many photos at once ---------- */
  const targets = selected.size ? photos.filter((p) => selected.has(p.uid)) : photos;
  const applyBulk = () => {
    const ids = new Set(targets.map((p) => p.uid));
    const { date, location, blanksOnly } = bulk;
    update((p) => ({
      ...p,
      photos: p.photos.map((x) => {
        if (!ids.has(x.uid)) return x;
        const patch: Partial<Photo> = {};
        if (date.trim() && (!blanksOnly || !x.date.trim())) patch.date = date.trim();
        if (location.trim() && (!blanksOnly || !x.location.trim())) patch.location = location.trim();
        return { ...x, ...patch };
      }),
    }), `updated details on ${plural(ids.size, 'photo')}`);
    setBulk((b) => ({ ...b, date: '', location: '' }));
  };

  /* ---------- uploads: pick or drop, one at a time with progress, skipping photos already here ---------- */
  const addFiles = async (files: File[]) => {
    const list = files.filter((f) => IMAGE.test(f.type));
    if (!list.length || !uploads) return;
    const known = new Set(photos.map((p) => p.sig).filter(Boolean));
    const state: Progress = { done: 0, total: list.length, skipped: [], failed: [] };
    setProgress({ ...state });
    for (const file of list) {
      try {
        const sig = await fingerprint(file);
        if (known.has(sig)) {
          state.skipped.push(file.name);
        } else {
          known.add(sig);
          const up = await uploadImage(file, 2000);
          const photo: EPhoto = {
            uid: newUid(),
            file: file.name.replace(/[^\w.-]+/g, '_').slice(0, 100) || 'photo.jpg',
            image: up.src, alt: '', date: '', location: '',
            tone: tones[Math.floor(Math.random() * tones.length)], w: up.width, h: up.height, sig,
          };
          update((p) => ({ ...p, photos: [...p.photos, photo] }));
        }
      } catch {
        state.failed.push(file.name);
      }
      state.done += 1;
      setProgress({ ...state });
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDropping(false);
    if (e.dataTransfer.files?.length) addFiles(Array.from(e.dataTransfer.files));
  };
  const onDragOver = (e: DragEvent) => {
    if (!uploads || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDropping(true);
  };

  /* ---------- description mode: enter saves and jumps to the next photo still missing one ---------- */
  const nextMissing = (from: number) => {
    for (let k = 1; k <= photos.length; k++) {
      const p = photos[(from + k) % photos.length];
      if (needsAlt(p) && p.uid !== focus) return p.uid;
    }
    return null;
  };
  const onAltKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    const next = nextMissing(focusIndex);
    if (next) setFocus(next);
  };

  const otherFolders = folders.filter((f) => f.uid !== project.uid);
  const usedAsCover = (p: EPhoto) => Boolean(p.image) && p.image === project.cover;

  return (
    <section
      className={`card folder-card${dropping ? ' is-dropping' : ''}`}
      id={`folder-${project.uid}`}
      aria-labelledby={`folder-${project.uid}-name`}
      onDragOver={onDragOver}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); }}
      onDrop={onDrop}
    >
      <header className="folder-head">
        <img className="folder-cover" src={thumb(project.cover, 160)} alt="" />
        <div className="folder-title">
          <input id={`folder-${project.uid}-name`} aria-label="folder name" value={project.name} onChange={(e) => update((p) => ({ ...p, name: e.target.value }))} />
          <span className="folder-meta">
            {plural(photos.length, 'photo')}
            {missing > 0 && <button type="button" className="pill warn" onClick={() => { if (!open) onToggle(); setOnlyMissing(true); }}>{missing} need a description</button>}
          </span>
        </div>
        <div className="folder-actions">
          {project.slug && <a className="btn ghost small" href={`/work/${project.slug}`} target="_blank" rel="noopener">view <span aria-hidden="true">↗</span></a>}
          <button type="button" className="btn ghost small icon-btn" aria-label={`move ${project.name} up`} disabled={index === 0} onClick={() => moveFolder(-1)}>↑</button>
          <button type="button" className="btn ghost small icon-btn" aria-label={`move ${project.name} down`} disabled={index === count - 1} onClick={() => moveFolder(1)}>↓</button>
          <button type="button" className="btn ghost small" aria-expanded={open} onClick={onToggle}>{open ? 'close' : 'edit'}</button>
        </div>
      </header>

      {open && (
        <div className="folder-body">
          <div className="folder-settings">
            <Field label="description" hint="shown at the top of the folder on the site" value={project.description} onChange={(v) => update((p) => ({ ...p, description: v }))} area />
            <div className="lab">
              <span>cover</span>
              <Picture src={project.cover} label="upload a different cover" busy={coverBusy} off={!uploads}
                onFile={async (file) => {
                  setCoverBusy(true);
                  try { const up = await uploadImage(file, 1000); update((p) => ({ ...p, cover: up.src })); } catch { /* shown by the browser */ }
                  setCoverBusy(false);
                }} />
              <small className="hint">or pick any photo below and choose &ldquo;use as cover&rdquo;.</small>
            </div>
            <div className="lab folder-crop">
              <span>thumbnail crop</span>
              <CropEditor src={project.cover} crop={project.crop ?? undefined} onChange={(crop) => update((p) => ({ ...p, crop: crop ?? null }))} />
            </div>
          </div>

          <div className={`drop${uploading ? ' is-busy' : ''}`}>
            <label className={`btn${!uploads || uploading ? ' is-off' : ''}`}>
              add photos
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" hidden disabled={!uploads || uploading}
                onChange={(e) => { const f = e.target.files; if (f?.length) addFiles(Array.from(f)); e.target.value = ''; }} />
            </label>
            <span className="drop-text">
              {!uploads ? 'photo storage isn’t connected here.'
                : progress && uploading ? `uploading ${progress.done + 1} of ${progress.total}…`
                : 'or drop photos anywhere on this folder.'}
            </span>
            {progress && uploading && <span className="bar" aria-hidden="true"><i style={{ width: `${(progress.done / progress.total) * 100}%` }} /></span>}
            {progress && !uploading && (
              <span className="drop-result" role="status">
                added {plural(progress.total - progress.skipped.length - progress.failed.length, 'photo')}
                {progress.skipped.length > 0 && ` · skipped ${progress.skipped.length} already in this folder`}
                {progress.failed.length > 0 && <span className="err"> · {progress.failed.length} didn&apos;t upload ({progress.failed.slice(0, 3).join(', ')})</span>}
                <button type="button" className="link" onClick={() => setProgress(null)}>ok</button>
              </span>
            )}
          </div>

          {photos.length > 0 && (
            <div className="grid-tools">
              <label className="check">
                <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(shown.map((p) => p.uid)))} />
                select all
              </label>
              <div className="seg" role="group" aria-label="show">
                <button type="button" aria-pressed={!onlyMissing} onClick={() => setOnlyMissing(false)}>all {photos.length}</button>
                <button type="button" aria-pressed={onlyMissing} onClick={() => { setOnlyMissing(true); const first = photos.find(needsAlt); if (first) setFocus(first.uid); }} disabled={!missing}>needs description {missing}</button>
              </div>
              <span className="hint grid-hint">{onlyMissing ? 'type a description, press enter for the next one.' : 'drag to reorder. click a photo to edit it.'}</span>
            </div>
          )}

          <div className={`bulk${selected.size ? ' has-selection' : ''}`}>
            <span className="bulk-label">{selected.size ? `${plural(selected.size, 'photo')} selected` : `details for all ${plural(photos.length, 'photo')}`}</span>
            <input aria-label="date" placeholder="date, e.g. june 2025" value={bulk.date} onChange={(e) => setBulk({ ...bulk, date: e.target.value })} />
            <input aria-label="location" placeholder="location, e.g. Mystic, CT" value={bulk.location} onChange={(e) => setBulk({ ...bulk, location: e.target.value })} />
            <label className="check"><input type="checkbox" checked={bulk.blanksOnly} onChange={(e) => setBulk({ ...bulk, blanksOnly: e.target.checked })} /> only fill blanks</label>
            <button type="button" className="btn small" disabled={!targets.length || (!bulk.date.trim() && !bulk.location.trim())} onClick={applyBulk}>apply</button>
            {selected.size > 0 && (
              <span className="bulk-more">
                {otherFolders.length > 0 && (
                  <select aria-label="move selected photos to folder" value="" onChange={(e) => { if (e.target.value) movePhotos([...selected], e.target.value); }}>
                    <option value="">move to…</option>
                    {otherFolders.map((f) => <option key={f.uid} value={f.uid}>{f.name}</option>)}
                  </select>
                )}
                <button type="button" className="btn danger small" onClick={() => removePhotos([...selected])}>remove</button>
                <button type="button" className="btn ghost small" onClick={() => setSelected(new Set())}>clear</button>
              </span>
            )}
          </div>

          <div className="photo-area">
            <div className="tiles-grid" ref={grid} role="list" aria-label={`${project.name} photos`}>
              {shown.map((p) => {
                const i = photos.indexOf(p);
                return (
                  <div
                    key={p.uid}
                    role="listitem"
                    className={`ptile${selected.has(p.uid) ? ' is-selected' : ''}${focus === p.uid ? ' is-focus' : ''}${dragUid === p.uid ? ' is-dragging' : ''}`}
                    data-tile={p.uid}
                    data-index={i}
                    onPointerDown={(e) => onTilePointerDown(e, p.uid)}
                  >
                    <button
                      type="button"
                      className="tile-open"
                      aria-label={`edit photo ${i + 1}${p.alt ? `: ${p.alt}` : ''}`}
                      aria-current={focus === p.uid ? 'true' : undefined}
                      onClick={(e) => {
                        if (justDragged.current) return;
                        if (e.shiftKey || e.metaKey || e.ctrlKey) toggle(p.uid, e.shiftKey);
                        else setFocus(focus === p.uid ? null : p.uid);
                      }}
                    >
                      {p.image
                        ? <img src={thumb(p.image)} alt="" draggable={false} onLoad={p.w && p.h ? undefined : (e) => {
                            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                            if (w && h) { const s = 2000 / Math.max(w, h); measure(p.uid, Math.round(w * s), Math.round(h * s)); }
                          }} />
                        : <span className={`tone-${p.tone} tile-ph`} />}
                    </button>
                    <label className="tile-check">
                      <input type="checkbox" checked={selected.has(p.uid)} aria-label={`select photo ${i + 1}`}
                        onChange={() => {}} onClick={(e) => { e.stopPropagation(); toggle(p.uid, e.shiftKey); }} />
                    </label>
                    {!onlyMissing && <span className="tile-grip" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="4" cy="3" r="1.1" /><circle cx="8" cy="3" r="1.1" /><circle cx="4" cy="6" r="1.1" /><circle cx="8" cy="6" r="1.1" /><circle cx="4" cy="9" r="1.1" /><circle cx="8" cy="9" r="1.1" /></svg></span>}
                    <span className="tile-badges">
                      {usedAsCover(p) && <span className="badge cover">cover</span>}
                      {needsAlt(p) && <span className="badge need" title="needs a description">no description</span>}
                    </span>
                    <span className="tile-num">{i + 1}</span>
                  </div>
                );
              })}
              {!photos.length && <p className="empty">no photos yet. add some above, or drop them here.</p>}
              {onlyMissing && !shown.length && photos.length > 0 && <p className="empty">every photo has a description. nice.</p>}
            </div>

            {focused && (
              <aside className="photo-panel" aria-label={`photo ${focusIndex + 1} details`}>
                <div className="pp-head">
                  <button type="button" className="btn ghost small icon-btn" aria-label="previous photo" onClick={() => setFocus(photos[(focusIndex - 1 + photos.length) % photos.length].uid)}>‹</button>
                  <b>photo {focusIndex + 1} of {photos.length}</b>
                  <button type="button" className="btn ghost small icon-btn" aria-label="next photo" onClick={() => setFocus(photos[(focusIndex + 1) % photos.length].uid)}>›</button>
                  <button type="button" className="btn ghost small icon-btn pp-close" aria-label="close photo details" onClick={() => setFocus(null)}>×</button>
                </div>
                {focused.image ? <img className="pp-img" src={thumb(focused.image, 640)} alt="" /> : <span className={`pp-img tone-${focused.tone}`} />}
                <div className="lab">
                  <label htmlFor={`alt-${focused.uid}`}>description for screen readers {needsAlt(focused) && <span className="pill warn">needed</span>}</label>
                  <textarea id={`alt-${focused.uid}`} key={focused.uid} autoFocus={onlyMissing} rows={3} value={focused.alt}
                    placeholder="what's in the photo, e.g. bride and groom laughing under an oak tree"
                    onChange={(e) => setPhoto(focused.uid, { alt: e.target.value })} onKeyDown={onAltKey} />
                  <small className="hint">a short sentence. press enter to jump to the next photo that needs one.</small>
                </div>
                <div className="pp-row">
                  <Field label="date" value={focused.date} placeholder="june 2025" onChange={(v) => setPhoto(focused.uid, { date: v })} />
                  <Field label="location" value={focused.location} placeholder="Mystic, CT" onChange={(v) => setPhoto(focused.uid, { location: v })} />
                </div>
                <Field label="file name" hint="shown in the title bar when a visitor opens the photo" value={focused.file} onChange={(v) => setPhoto(focused.uid, { file: v })} />
                <div className="pp-actions">
                  <button type="button" className="btn ghost small" disabled={!focused.image || usedAsCover(focused)} onClick={() => update((p) => ({ ...p, cover: focused.image! }))}>
                    {usedAsCover(focused) ? 'this is the cover' : 'use as cover'}
                  </button>
                  <label className={`btn ghost small${!uploads ? ' is-off' : ''}`}>
                    replace image
                    <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!uploads}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const [up, sig] = await Promise.all([uploadImage(f, 2000), fingerprint(f)]);
                        setPhoto(focused.uid, { image: up.src, w: up.width, h: up.height, sig });
                      }} />
                  </label>
                  <span className="pp-move">
                    <button type="button" className="btn ghost small" disabled={focusIndex === 0} onClick={() => reorder(focused.uid, 0)}>move to start</button>
                    <button type="button" className="btn ghost small icon-btn" aria-label="move earlier" disabled={focusIndex === 0} onClick={() => reorder(focused.uid, focusIndex - 1)}>←</button>
                    <button type="button" className="btn ghost small icon-btn" aria-label="move later" disabled={focusIndex === photos.length - 1} onClick={() => reorder(focused.uid, focusIndex + 1)}>→</button>
                  </span>
                  <button type="button" className="btn danger small" onClick={() => removePhotos([focused.uid])}>remove</button>
                </div>
              </aside>
            )}
          </div>

          <div className="row-actions folder-foot">
            <span className="hint">{project.slug ? `its page is /work/${project.slug}. the link stays the same if you rename it.` : 'its page link is made from the name when you save.'}</span>
            <button type="button" className="btn danger small" onClick={removeFolder}>delete this folder</button>
          </div>
        </div>
      )}
    </section>
  );
}
