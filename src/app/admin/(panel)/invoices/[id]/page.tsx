import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InvoiceEditor } from '@/components/admin/InvoiceEditor';
import { cleanInvoice } from '@/content/invoice';
import { getContentForAdmin } from '@/server/content';
import { listInquiries } from '@/server/inquiries';
import { getInvoice, getInvoiceSettings } from '@/server/invoices';

export const metadata: Metadata = { title: 'invoice' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ inquiry?: string }> };

export default async function InvoicePage({ params, searchParams }: Props) {
  const [{ id }, { inquiry }] = await Promise.all([params, searchParams]);
  const { site } = (await getContentForAdmin()).content;
  const settings = await getInvoiceSettings(site.name, site.email);

  let invoice;
  if (id === 'new') {
    // started from an inquiry: the client, shoot and date are filled in from what they sent
    const from = inquiry ? (await listInquiries().catch(() => [])).find((i) => i.id === Number(inquiry)) : undefined;
    invoice = cleanInvoice(
      from
        ? {
            client: { name: from.name, email: from.email },
            shoot: [from.type, from.shoot_date, from.location].filter(Boolean).join(', '),
            items: [{ description: `${from.type} photography`, qty: 1, rate: 0 }],
            inquiryId: from.id,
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

  return <InvoiceEditor key={invoice.id ?? 'new'} initial={invoice} settings={settings} theme={site.theme} />;
}
