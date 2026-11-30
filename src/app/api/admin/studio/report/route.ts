import { guard } from '@/server/auth';
import { buildReport, currentMonth, studioConnected } from '@/server/studio';

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!studioConnected()) return Response.json({ ok: false, error: 'not_connected' }, { status: 503 });
  const asked = new URL(request.url).searchParams.get('month') ?? '';
  const now = currentMonth();
  return Response.json(await buildReport(/^\d{4}-\d{2}$/.test(asked) && asked <= now ? asked : now));
}
