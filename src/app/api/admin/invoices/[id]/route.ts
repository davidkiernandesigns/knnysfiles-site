import { guard } from '@/server/auth';
import { friendly } from '@/server/reply';
import { getContentForAdmin } from '@/server/content';
import { cleanInvoice, deleteInvoice, getInvoice, getInvoiceSettings, invoiceStatuses, saveInvoice, setInvoiceStatus } from '@/server/invoices';

type Ctx = { params: Promise<{ id: string }> };
const idOf = async (ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export async function GET(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const id = await idOf(ctx);
  const invoice = id ? await getInvoice(id) : null;
  return invoice ? Response.json({ invoice }) : Response.json({ error: 'not found' }, { status: 404 });
}

export async function PUT(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const id = await idOf(ctx);
  const before = id ? await getInvoice(id) : null;
  if (!id || !before) return Response.json({ error: 'not found' }, { status: 404 });
  const { site } = (await getContentForAdmin()).content;
  const settings = await getInvoiceSettings(site.name, site.email);
  const invoice = cleanInvoice({ clientId: before.clientId, shootId: before.shootId, ...(await request.json().catch(() => ({}))), id }, settings);
  try {
    return Response.json({ invoice: await saveInvoice(invoice, settings) });
  } catch {
    return Response.json({ error: 'could not save the invoice' }, { status: 503 });
  }
}

/* status only, from the invoice list */
export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const id = await idOf(ctx);
  const body = (await request.json().catch(() => null)) as { status?: unknown } | null;
  const status = invoiceStatuses.find((s) => s === body?.status);
  if (!id || !status) return Response.json({ error: 'bad request' }, { status: 400 });
  const updated = await setInvoiceStatus(id, status).catch(() => null);
  return updated ? Response.json({ invoice: updated }) : Response.json({ error: 'not found' }, { status: 404 });
}

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await guard(request);
  if (denied) return denied;
  const id = await idOf(ctx);
  if (!id) return Response.json({ error: 'not found' }, { status: 404 });
  return friendly(async () => { await deleteInvoice(id); return { ok: true }; });
}
