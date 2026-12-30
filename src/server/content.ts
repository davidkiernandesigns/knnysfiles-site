import { cache } from 'react';
import { connection } from 'next/server';
import { defaultExpect, defaultTheme, seed, type AboutDoc, type Content, type Photo, type Project, type SiteDoc, type Tone } from '@/content/site';
import { getDb } from './db';
import type { D1 } from './types';

const tones: Tone[] = ['mocha', 'taupe', 'umber', 'stone'];
const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const src = (v: unknown) => {
  const s = str(v, 500).trim();
  return /^(\/|https:\/\/)/.test(s) ? s : '';
};
const wall = (v: unknown, fallback: SiteDoc['heroWallpaper']): SiteDoc['heroWallpaper'] => {
  const o = (v ?? {}) as Record<string, unknown>;
  const s = src(o.src);
  const width = Number(o.width);
  const height = Number(o.height);
  return s && width > 0 && height > 0 ? { src: s, width: Math.round(width), height: Math.round(height) } : fallback;
};

const hex = (v: unknown, fallback: string) => {
  const s = str(v, 7).trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(s) ? s : fallback;
};
const theme = (v: unknown): SiteDoc['theme'] => {
  const o = (v ?? {}) as Record<string, unknown>;
  return {
    background: hex(o.background, defaultTheme.background),
    text: hex(o.text, defaultTheme.text),
    highlight: hex(o.highlight, defaultTheme.highlight),
    accent: hex(o.accent, defaultTheme.accent),
  };
};
/* instagram.com/knnysfiles or @knnysfiles both become a full https link */
const instagram = (v: unknown) => {
  let s = str(v, 300).trim();
  if (/^@?[A-Za-z0-9._]{1,30}$/.test(s)) s = `https://www.instagram.com/${s.replace(/^@/, '')}/`;
  else if (s && !/^https?:\/\//i.test(s)) s = `https://${s}`;
  s = s.replace(/^http:\/\//i, 'https://');
  try {
    return new URL(s).protocol === 'https:' ? s : '';
  } catch {
    return '';
  }
};
const crop = (v: unknown) => {
  const o = (v ?? null) as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return undefined;
  const n = (x: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(x)) ? Math.min(hi, Math.max(lo, Number(x))) : d);
  const c = { x: Math.round(n(o.x, 0, 100, 50) * 10) / 10, y: Math.round(n(o.y, 0, 100, 50) * 10) / 10, zoom: Math.round(n(o.zoom, 1, 3, 1) * 100) / 100 };
  return c.x === 50 && c.y === 50 && c.zoom === 1 ? undefined : c;
};
const expect = (v: unknown): SiteDoc['expect'] => {
  const o = (v ?? null) as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return defaultExpect;
  const steps = Array.isArray(o.steps)
    ? o.steps.slice(0, 6).map((x: Record<string, unknown>) => ({ title: str(x?.title, 80).trim(), text: str(x?.text, 300).trim() })).filter((x) => x.title || x.text)
    : defaultExpect.steps;
  return { heading: typeof o.heading === 'string' ? str(o.heading, 120) : defaultExpect.heading, steps };
};
const slugOf = (v: unknown) => str(v, 80).toLowerCase().replace(/[^a-z0-9-]+/g, '');
const size = (v: unknown) => {
  const n = Math.round(Number(v));
  return n > 0 && n < 20000 ? n : undefined;
};

/* Everything that arrives from the editor is cleaned here, so the public site can trust what it reads. */
export function cleanContent(input: unknown): Content | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, any>;
  const s = raw.site ?? {};
  const a = raw.about ?? {};
  const site: SiteDoc = {
    name: str(s.name, 80).trim() || seed.site.name,
    tagline: str(s.tagline, 200),
    city: str(s.city, 80),
    email: str(s.email, 200).trim(),
    emailShort: str(s.emailShort, 80).trim(),
    heroWallpaper: wall(s.heroWallpaper, seed.site.heroWallpaper),
    heroWallpaperSmall: wall(s.heroWallpaperSmall, seed.site.heroWallpaperSmall),
    inquiryIntro: str(s.inquiryIntro, 400),
    photoDimensions: str(s.photoDimensions, 60),
    theme: theme(s.theme),
    featured: slugOf(s.featured),
    expect: expect(s.expect),
  };
  const about: AboutDoc = {
    portrait: src(a.portrait) || seed.about.portrait,
    portraitAlt: str(a.portraitAlt, 300),
    portraitFile: str(a.portraitFile, 80),
    bioLead: str(a.bioLead, 600),
    bioBody: str(a.bioBody, 3000),
    instagramHandle: str(a.instagramHandle, 80).trim(),
    instagramUrl: instagram(a.instagramUrl) || seed.about.instagramUrl,
  };
  if (!Array.isArray(raw.projects)) return null;
  const used = new Set<string>();
  const projects: Project[] = [];
  for (const p of raw.projects.slice(0, 40)) {
    const name = str(p?.name, 80).trim();
    let slug = str(p?.slug, 80).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!name) continue;
    if (!slug) slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'folder';
    const base = slug;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    const photos: Photo[] = (Array.isArray(p.photos) ? p.photos : []).slice(0, 400).map((x: Record<string, unknown>, i: number) => ({
      file: str(x?.file, 120) || `photo_${String(i + 1).padStart(4, '0')}.jpg`,
      image: src(x?.image) || null,
      alt: str(x?.alt, 300),
      date: str(x?.date, 80),
      location: str(x?.location, 160),
      tone: tones.includes(x?.tone as Tone) ? (x.tone as Tone) : tones[i % tones.length],
      ...(size(x?.w) && size(x?.h) ? { w: size(x?.w), h: size(x?.h) } : {}),
      ...(typeof x?.sig === 'string' && /^[a-f0-9]{16,64}$/.test(x.sig) ? { sig: x.sig } : {}),
    }));
    const c = crop(p.crop);
    projects.push({ slug, name, order: projects.length + 1, cover: src(p.cover) || seed.projects[0].cover, description: str(p.description, 1500), photos, ...(c ? { crop: c } : {}) });
  }
  if (!projects.length) return null;
  return { site, about, projects };
}

function toWrites(db: D1, content: Content) {
  const upsert = (key: string, value: unknown) =>
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(value));
  return [
    upsert('site', content.site),
    upsert('about', content.about),
    // home page thumbnail crops, by folder link. kept apart from the folders table so it needed no change to it.
    upsert('crops', Object.fromEntries(content.projects.filter((p) => p.crop).map((p) => [p.slug, p.crop]))),
    db.prepare('DELETE FROM projects'),
    ...content.projects.map((p, i) =>
      db.prepare('INSERT INTO projects (slug, name, sort, cover, description, photos) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(p.slug, p.name, i + 1, p.cover, p.description, JSON.stringify(p.photos)),
    ),
  ];
}

/* "before" is what the save replaces. it's kept in the same transaction, so undo always has the version just before */
export async function writeContent(db: D1, content: Content, before?: Content) {
  await db.batch([
    ...toWrites(db, content),
    ...(before ? [db.prepare('INSERT INTO content_previous (id, saved_at, content) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET saved_at = excluded.saved_at, content = excluded.content').bind(Date.now(), JSON.stringify(before))] : []),
  ]);
}

export async function previousContent(db: D1): Promise<Content | null> {
  const row = await db.prepare('SELECT content FROM content_previous WHERE id = 1').first<{ content: string }>();
  try { return row ? cleanContent(JSON.parse(row.content)) : null; } catch { return null; }
}

export async function restorePrevious(db: D1): Promise<Content | null> {
  const [previous, now] = await Promise.all([previousContent(db), readContent(db)]);
  if (!previous) return null;
  await writeContent(db, previous, now);
  return previous;
}

async function readContent(db: D1): Promise<Content> {
  const [settings, rows] = await Promise.all([
    db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>(),
    db.prepare('SELECT slug, name, sort, cover, description, photos FROM projects ORDER BY sort').all<{
      slug: string; name: string; sort: number; cover: string; description: string; photos: string;
    }>(),
  ]);
  if (!settings.results.length && !rows.results.length) {
    await writeContent(db, seed);
    return seed;
  }
  const doc = (key: string) => {
    const row = settings.results.find((r) => r.key === key);
    try { return row ? JSON.parse(row.value) : {}; } catch { return {}; }
  };
  return {
    site: (() => { const s = { ...seed.site, ...doc('site') }; return { ...s, theme: theme(s.theme), featured: slugOf(s.featured), expect: expect(s.expect) }; })(),
    about: { ...seed.about, ...doc('about') },
    projects: rows.results.map((r) => {
      const c = crop((doc('crops') as Record<string, unknown>)[r.slug]);
      return {
        slug: r.slug, name: r.name, order: r.sort, cover: r.cover, description: r.description,
        photos: (() => { try { return JSON.parse(r.photos) as Photo[]; } catch { return []; } })(),
        ...(c ? { crop: c } : {}),
      };
    }),
  };
}

/* Server components call this. It is per request, and it opts the page out of static rendering so edits show up. */
export const getContent = cache(async (): Promise<Content> => {
  await connection();
  try {
    const db = await getDb();
    return db ? await readContent(db) : seed;
  } catch (error) {
    console.error('content: falling back to the starting content', error);
    return seed;
  }
});

/* The admin reads the same thing without opting into anything. */
export const getContentForAdmin = cache(async (): Promise<{ content: Content; connected: boolean }> => {
  const db = await getDb();
  return { content: db ? await readContent(db) : seed, connected: Boolean(db) };
});
