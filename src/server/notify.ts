import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { Content } from '@/content/site';
import { getEnv } from './env';

/* An email to the owner for every new inquiry, sent by Cloudflare (Email Routing). It is free to addresses verified
   in the Cloudflare account, so there is no other service and no API key. Off until the EMAIL binding, MAIL_TO and
   MAIL_FROM are all there (wrangler.jsonc). The inquiry is always saved first, so a failed email never loses a
   booking: it is still in /admin. Reply-to is the visitor, so answering the email answers them. */

export type InquiryMail = { name: string; email: string; type: string; date: string; location: string; message: string; source: string };

export const mailConfigured = () => {
  const { mailTo, mailFrom, EMAIL } = getEnv();
  return Boolean(mailTo && mailFrom && EMAIL);
};

/* "the archive <bookings@domain.com>" or a bare address */
const sender = (from: string) => {
  const m = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(from);
  return m && m[1] ? { name: m[1], email: m[2] } : (m ? m[2] : from.trim());
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

export function inquiryEmail(i: InquiryMail, site: Content['site'], adminUrl: string) {
  const subject = oneLine(`new inquiry: ${i.name} · ${i.type}${i.date ? ` · ${i.date}` : ''}`).slice(0, 180);
  const rows: [string, string][] = [
    ['name', i.name], ['email', i.email], ['shoot', i.type], ['date', i.date], ['location', i.location], ['found the site through', i.source],
  ].filter(([, v]) => v) as [string, string][];
  const text = [
    `new inquiry on ${site.name}`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    i.message ? `${i.message}\n` : null,
    `reply to this email to answer ${i.name.split(' ')[0] || 'them'} directly.`,
    `all inquiries: ${adminUrl}`,
  ].filter((l) => l !== null).join('\n');

  // a plain light email: it reads in every mail app, light or dark, with the brand color as the one accent
  const brand = /^#[0-9a-f]{6}$/i.test(site.theme.highlight) ? site.theme.highlight : '#2152d6';
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f2ee;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#161616">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="padding:22px 26px 18px;border-bottom:3px solid ${brand}">
<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b6b6b">new inquiry</div>
<div style="font-size:26px;font-weight:600;line-height:1.2;margin-top:4px">${esc(i.name)}</div>
<div style="font-size:15px;color:#444;margin-top:2px">${esc([i.type, i.date, i.location].filter(Boolean).join(' · '))}</div>
</td></tr>
<tr><td style="padding:18px 26px">
<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.5">
${rows.map(([k, v]) => `<tr><td style="color:#6b6b6b;padding:3px 16px 3px 0;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:3px 0">${k === 'email' ? `<a href="mailto:${esc(v)}" style="color:${brand}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}
</table>
${i.message ? `<div style="margin-top:16px;padding:14px 16px;background:#f4f2ee;border-radius:8px;font-size:15px;line-height:1.55;white-space:pre-wrap">${esc(i.message)}</div>` : ''}
</td></tr>
<tr><td style="padding:0 26px 22px;font-size:13px;color:#6b6b6b">reply to this email to answer ${esc(i.name.split(' ')[0] || 'them')} directly · <a href="${esc(adminUrl)}" style="color:${brand}">open inquiries</a></td></tr>
</table>
<div style="max-width:560px;margin:10px auto 0;font-size:12px;color:#8a8a8a;text-align:center">${esc(site.name)}</div>
</body></html>`;
  return { subject, text, html };
}

async function send(i: InquiryMail, site: Content['site'], adminUrl: string) {
  const { mailTo, mailFrom, EMAIL } = getEnv();
  const mail = inquiryEmail(i, site, adminUrl);
  await EMAIL!.send({
    from: sender(mailFrom),
    to: mailTo.split(',').map((s) => s.trim()).filter(Boolean),
    replyTo: /^\S+@\S+\.\S+$/.test(i.email) ? i.email : undefined,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}

/* sends in the background where Cloudflare allows it, so the visitor's "sent" screen doesn't wait on the email */
export function notifyInquiry(i: InquiryMail, site: Content['site'], adminUrl: string) {
  if (!mailConfigured()) return;
  const job = send(i, site, adminUrl).catch((error) => console.error('inquiry email failed (the inquiry is saved):', error));
  try {
    getCloudflareContext().ctx.waitUntil(job);
  } catch {
    /* not on Cloudflare: the promise still runs */
  }
}
