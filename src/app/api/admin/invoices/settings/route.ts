import { guard } from '@/server/auth';
import { getContentForAdmin } from '@/server/content';
import { cleanSettings, defaultSettings, getInvoiceSettings, saveInvoiceSettings } from '@/server/invoices';

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const { site } = (await getContentForAdmin()).content;
  return Response.json({ settings: await getInvoiceSettings(site.name, site.email) });
}

export async function PUT(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const { site } = (await getContentForAdmin()).content;
  const settings = cleanSettings(await request.json().catch(() => ({})), defaultSettings(site.name, site.email));
  try {
    await saveInvoiceSettings(settings);
    return Response.json({ settings });
  } catch {
    return Response.json({ error: 'could not save your details' }, { status: 503 });
  }
}
