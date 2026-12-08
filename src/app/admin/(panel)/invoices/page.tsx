import type { Metadata } from 'next';
import { InvoiceList } from '@/components/admin/InvoiceList';
import { getContentForAdmin } from '@/server/content';
import { getInvoiceSettings, listInvoices } from '@/server/invoices';

export const metadata: Metadata = { title: 'invoices' };

export default async function InvoicesPage() {
  const { site } = (await getContentForAdmin().catch(() => null))?.content ?? { site: { name: 'the archive', email: '' } };
  const [invoices, settings] = await Promise.all([listInvoices().catch(() => []), getInvoiceSettings(site.name, site.email).catch(() => null)]);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>invoices</h1>
          <p>branded invoices for your shoots. save one as a pdf and send it to your client.</p>
        </div>
      </div>
      {settings ? <InvoiceList invoices={invoices} initialSettings={settings} /> : <p className="note">the database isn&apos;t connected, so invoices are off.</p>}
    </>
  );
}
