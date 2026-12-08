import type { CSSProperties } from 'react';
import type { Theme } from '@/content/site';
import { totals, type Invoice, type InvoiceSettings } from '@/content/invoice';

export const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export const longDate = (d: string) =>
  d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

/* The invoice as the client's customer sees it: a white letter-size sheet in the site's brand.
   The site name is set in the display face, rules and the total use the highlight color, and it prints to PDF as shown. */
export function InvoicePaper({ invoice, settings, theme }: { invoice: Invoice; settings: InvoiceSettings; theme: Theme }) {
  const t = totals(invoice);
  const from = [settings.owner, ...lines(settings.address), settings.phone, settings.email, settings.website].filter(Boolean);
  const to = [invoice.client.name, ...lines(invoice.client.address), invoice.client.phone, invoice.client.email].filter(Boolean);
  const style = { '--brand': theme.highlight } as CSSProperties;

  return (
    <article className="inv-paper" style={style} aria-label={`invoice ${invoice.number || 'draft'}`}>
      <header className="inv-top">
        <div>
          <h1 className="inv-brand">{settings.business}</h1>
          <p className="inv-from">{from.map((l, i) => <span key={i}>{l}</span>)}</p>
        </div>
        <div className="inv-title">
          <h2>invoice</h2>
          <dl>
            <div><dt>number</dt><dd>{invoice.number || 'assigned on save'}</dd></div>
            <div><dt>issued</dt><dd>{longDate(invoice.issueDate)}</dd></div>
            <div><dt>due</dt><dd>{longDate(invoice.dueDate)}</dd></div>
          </dl>
          {invoice.status === 'paid' && <span className="inv-stamp">paid</span>}
          {invoice.status === 'void' && <span className="inv-stamp inv-stamp--void">void</span>}
        </div>
      </header>

      <section className="inv-parties">
        <div>
          <h3>bill to</h3>
          <p>{to.length ? to.map((l, i) => <span key={i}>{l}</span>) : <span className="inv-muted">client name</span>}</p>
        </div>
        {invoice.shoot && (
          <div>
            <h3>for</h3>
            <p><span>{invoice.shoot}</span></p>
          </div>
        )}
      </section>

      <table className="inv-items">
        <thead>
          <tr><th>description</th><th className="num">qty</th><th className="num">rate</th><th className="num">amount</th></tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={i}>
              <td>{item.description || <span className="inv-muted">item</span>}</td>
              <td className="num">{item.qty}</td>
              <td className="num">{money(item.rate)}</td>
              <td className="num">{money(Math.round(item.qty * item.rate))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="inv-sum">
        <dl>
          <div><dt>subtotal</dt><dd>{money(t.subtotal)}</dd></div>
          {t.discount > 0 && <div><dt>discount{invoice.discountPercent ? ` (${invoice.discountPercent}%)` : ''}</dt><dd>−{money(t.discount)}</dd></div>}
          {invoice.taxRate > 0 && <div><dt>sales tax ({invoice.taxRate}%)</dt><dd>{money(t.tax)}</dd></div>}
          <div className="inv-total"><dt>total</dt><dd>{money(t.total)}</dd></div>
          {t.paid > 0 && <div><dt>paid</dt><dd>−{money(t.paid)}</dd></div>}
          {t.paid > 0 && <div className="inv-due"><dt>balance due</dt><dd>{money(Math.max(0, t.balance))}</dd></div>}
        </dl>
      </section>

      {(settings.payment || invoice.notes) && (
        <section className="inv-notes">
          {settings.payment && <div><h3>how to pay</h3><p>{lines(settings.payment).map((l, i) => <span key={i}>{l}</span>)}</p></div>}
          {invoice.notes && <div><h3>notes</h3><p>{lines(invoice.notes).map((l, i) => <span key={i}>{l}</span>)}</p></div>}
        </section>
      )}

      {settings.terms && <footer className="inv-terms">{settings.terms}</footer>}
    </article>
  );
}
