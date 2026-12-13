import { guard } from '@/server/auth';
import type { Content } from '@/content/site';
import { cleanContent, getContentForAdmin, writeContent } from '@/server/content';
import { getDb } from '@/server/db';
import { deleteMedia } from '@/server/media';

const mediaKeys = (content: { site: unknown; about: unknown; projects: unknown }) =>
  new Set(JSON.stringify(content).match(/\/media\/[A-Za-z0-9/_.-]+/g)?.map((m) => m.slice(7)) ?? []);

/* A settings field the editor didn't send at all keeps its saved value. This covers an admin tab that was opened
   before an update and doesn't know a newer setting yet (a featured folder, the after-inquiry steps, a crop):
   saving from it can't reset what was set elsewhere. A field the editor does send, even empty or null, wins. */
function keepUnsent(raw: unknown, before: Content): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as Record<string, any>;
  const bySlug = new Map(before.projects.map((p) => [p.slug, p]));
  return {
    ...r,
    site: r.site && typeof r.site === 'object' ? { ...before.site, ...r.site } : r.site,
    about: r.about && typeof r.about === 'object' ? { ...before.about, ...r.about } : r.about,
    projects: Array.isArray(r.projects)
      ? r.projects.map((p: Record<string, unknown>) => {
          const old = p && typeof p.slug === 'string' ? bySlug.get(p.slug) : undefined;
          return old && !('crop' in p) && old.crop ? { ...p, crop: old.crop } : p;
        })
      : r.projects,
  };
}

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  return Response.json(await getContentForAdmin());
}

export async function PUT(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const db = await getDb();
  if (!db) return Response.json({ error: 'the database is not connected' }, { status: 503 });
  const raw = await request.json().catch(() => null);
  const before = (await getContentForAdmin()).content;
  const content = cleanContent(keepUnsent(raw, before));
  if (!content) return Response.json({ error: 'nothing to save: keep at least one folder' }, { status: 422 });

  await writeContent(db, content);

  // photos that are no longer used anywhere come out of storage
  const kept = mediaKeys(content);
  const gone = [...mediaKeys(before)].filter((key) => !kept.has(key));
  await deleteMedia(gone).catch(() => {});
  return Response.json({ ok: true, content });
}
