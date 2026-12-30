import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InvoiceEditor } from '@/components/admin/InvoiceEditor';
import { cleanInvoice } from '@/content/invoice';
import { getContentForAdmin } from '@/server/content';
import { shootPaid } from '@/content/crm';
import { loadCrm } from '@/server/crm';
import { getInvoice, getInvoiceSettings } from '@/server/invoices';

export const metadata: Metadata = { title: 'invoice' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ inquiry?: string; shoot?: string; client?: string }> };

export default async function InvoicePage({ params, searchParams }: Props) {
  const [{ id }, ask, data] = await Promise.all([params, searchParams, loadCrm()]);
  const { site } = (await getContentForAdmin()).content;
  const settings = await getInvoiceSettings(site.name, site.email);

  let invoice;
  if (id === 'new') {
    // started from a shoot, an inquiry or a client: whatever is already known is filled in
    const shoot = data.shoots.find((s) => s.id === Number(ask.shoot)) ?? data.shoots.find((s) => s.inquiry_id !== null && s.inquiry_id === Number(ask.inquiry));
    const from = data.inquiries.find((i) => i.id === (shoot?.inquiry_id ?? Number(ask.inquiry)));
    const client = data.clients.find((c) => c.id === (shoot?.client_id ?? from?.client_id ?? Number(ask.client)));
    const type = shoot?.type || from?.type || '';
    const day = shoot?.shoot_date ? new Date(`${shoot.shoot_date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).toLowerCase() : from?.shoot_date;
    invoice = cleanInvoice(
      shoot || from || client
        ? {
            client: { name: client?.name ?? from?.name, email: client?.email ?? from?.email, phone: client?.phone, address: client?.address },
            shoot: [type, day, shoot?.location || from?.location].filter(Boolean).join(', '),
            items: [{ description: type ? `${type} photography` : '', qty: 1, rate: shoot?.price ?? 0 }],
            inquiryId: from?.id, clientId: client?.id, shootId: shoot?.id,
            // money already taken on the shoot counts, as long as this is its first invoice
            paid: shoot && !data.invoices.some((i) => i.shootId === shoot.id && i.status !== 'void') ? shootPaid(shoot, data.payments) : 0,
          }
        : {},
      settings,
    );
  } else {
    const n = Number(id);
    invoice = Number.isInteger(n) ? await getInvoice(n) : null;
    if (!invoice) notFound();
    invoice = cleanInvoice(invoice, settings);
  }

  return (
    <InvoiceEditor
      key={invoice.id ?? 'new'} initial={invoice} settings={settings} theme={site.theme}
      clients={data.clients.map(({ id, name, email, phone, address }) => ({ id, name, email, phone, address }))}
      shoots={data.shoots.map(({ id, title, client_id }) => ({ id, title, client_id }))}
    />
  );
}
