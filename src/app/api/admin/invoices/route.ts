import { guard } from '@/server/auth';
import { getContentForAdmin } from '@/server/content';
import { cleanInvoice, getInvoiceSettings, listInvoices, saveInvoice } from '@/server/invoices';

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  return Response.json({ invoices: await listInvoices() });
}

export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const { site } = (await getContentForAdmin()).content;
  const settings = await getInvoiceSettings(site.name, site.email);
  const invoice = cleanInvoice({ ...(await request.json().catch(() => ({}))), id: null }, settings);
  try {
    return Response.json({ invoice: await saveInvoice(invoice, settings) });
  } catch {
    return Response.json({ error: 'could not save the invoice' }, { status: 503 });
  }
}
