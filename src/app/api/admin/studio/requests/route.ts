import { guard } from '@/server/auth';
import { studio, studioConnected } from '@/server/studio';

/* A change request from the admin. Photos were uploaded to this site's own storage first (upload ?for=request),
   so Studio OS only gets links to /media/<id>.jpg on this site. */
export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!studioConnected()) return Response.json({ ok: false, error: 'not_connected' }, { status: 503 });
  const b = (await request.json().catch(() => null)) as { title?: unknown; details?: unknown; urgency?: unknown; photos?: unknown } | null;
  if (!b) return Response.json({ ok: false, error: 'bad_request' }, { status: 400 });
  const origin = new URL(request.url).origin;
  const photos = (Array.isArray(b.photos) ? b.photos : [])
    .filter((id): id is string => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id))
    .slice(0, 8)
    .map((id) => `${origin}/media/${id}.jpg`);
  const r = await studio('/requests', { method: 'POST', body: { title: b.title, details: b.details, urgency: b.urgency, photos } });
  return r.ok
    ? Response.json(r.data)
    : Response.json({ ok: false, error: (r.data?.error as string) || 'studio_unreachable' }, { status: r.status === 400 ? 400 : 502 });
}
