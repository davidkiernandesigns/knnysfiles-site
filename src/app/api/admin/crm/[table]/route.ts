import { guard } from '@/server/auth';
import { addRecord, isTable } from '@/server/crm';
import { friendly } from '@/server/reply';

export async function POST(request: Request, ctx: { params: Promise<{ table: string }> }) {
  const denied = await guard(request);
  if (denied) return denied;
  const { table } = await ctx.params;
  if (!isTable(table)) return Response.json({ error: 'not found' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return friendly(async () => ({ ok: true, id: await addRecord(table, body ?? {}) }));
}
