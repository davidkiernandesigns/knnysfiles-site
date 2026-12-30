import { guard } from '@/server/auth';
import { deleteRecord, isTable, updateRecord } from '@/server/crm';
import { friendly } from '@/server/reply';

type Ctx = { params: Promise<{ table: string; id: string }> };
const target = async (ctx: Ctx) => {
  const { table, id } = await ctx.params;
  const n = Number(id);
  return isTable(table) && Number.isInteger(n) && n > 0 ? { table, id: n } : null;
};
const missing = () => Response.json({ error: 'not found' }, { status: 404 });

export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const t = await target(ctx);
  if (!t) return missing();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return friendly(async () => ({ ok: await updateRecord(t.table, t.id, body ?? {}) }));
}

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const t = await target(ctx);
  if (!t) return missing();
  return friendly(async () => ({ ok: await deleteRecord(t.table, t.id) }));
}
