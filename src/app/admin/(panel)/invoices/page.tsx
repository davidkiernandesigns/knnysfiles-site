import type { Metadata } from 'next';
import { InvoiceList } from '@/components/admin/InvoiceList';
import { getContentForAdmin } from '@/server/content';
import { todayHere } from '@/content/crm';
import { loadCrm } from '@/server/crm';
import { getInvoiceSettings } from '@/server/invoices';

export const metadata: Metadata = { title: 'invoices' };

export default async function InvoicesPage() {
  const { site } = (await getContentForAdmin().catch(() => null))?.content ?? { site: { name: 'the archive', email: '' } };
  const [{ invoices, payments }, settings] = await Promise.all([loadCrm(), getInvoiceSettings(site.name, site.email).catch(() => null)]);
  // by the day the money came in, deposits included, not by the date on the invoice
  const year = todayHere().slice(0, 4);
  const paidThisYear = payments.reduce((n, p) => n + (p.invoice_id && p.kind === 'in' && p.date.startsWith(year) ? p.amount : 0), 0);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>invoices</h1>
          <p>branded invoices for your shoots. save one as a pdf and send it to your client.</p>
        </div>
      </div>
      {settings ? <InvoiceList invoices={invoices} initialSettings={settings} paidThisYear={paidThisYear} /> : <p className="note">the database isn&apos;t connected, so invoices are off.</p>}
    </>
  );
}
