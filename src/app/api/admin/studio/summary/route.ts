import { guard } from '@/server/auth';
import { studio, studioConnected } from '@/server/studio';

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!studioConnected()) return Response.json({ ok: false, error: 'not_connected' }, { status: 503 });
  const r = await studio('/summary');
  return r.ok ? Response.json(r.data) : Response.json({ ok: false, error: 'studio_unreachable' }, { status: 502 });
}
