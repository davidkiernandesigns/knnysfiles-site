import type { Metadata } from 'next';
import { TitleBar } from '@/components/Window';
import { getContent } from '@/server/content';
import { pageMeta } from '@/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const content = await getContent();
  return {
    title: 'privacy',
    ...pageMeta(content, { path: '/privacy', title: `privacy, ${content.site.name}`, description: `What ${content.site.name} collects from visitors and what it is used for.` }),
  };
}

/* Written from what the code actually does (src/server, src/track.ts). If the site starts collecting something new,
   update this page in the same change. Last reviewed with the code on the date below. */
const UPDATED = 'december 29, 2026';

export default async function PrivacyPage() {
  const { about, site } = await getContent();
  const email = site.email && !site.email.startsWith('[') ? site.email : '';
  const contact = email ? <a href={`mailto:${email}`}>{email}</a> : 'the email address on the contact form';
  return (
    <main className="legal-page">
      <article className="window legal-window" aria-labelledby="privacy-title">
        <TitleBar title="privacy.txt" />
        <div className="legal-body">
          <h1 id="privacy-title">privacy</h1>
          <p className="legal-meta">{site.name} · updated {UPDATED}</p>

          <h2>what this site collects</h2>
          <p><b>when you send an inquiry:</b> your name, email, the kind of shoot, the date and location if you give them, your message, and where you found the site (for example instagram, a google search, or a campaign link). it&apos;s used only to reply to you and plan your shoot.</p>
          <p><b>when you visit:</b> which pages you open, which links you click (like instagram or email), the site that sent you, campaign tags in the link, your device type (phone, tablet or desktop) and your country. this is counted to see how the site is doing.</p>

          <h2>what it doesn&apos;t collect</h2>
          <ul>
            <li>no cookies for visitors, and no advertising or third-party tracking scripts.</li>
            <li>your ip address is never stored. to count unique visitors, the site keeps a one-way code made from your address, browser and the date, which changes every day and can&apos;t be turned back into your address.</li>
            <li>if your browser sends &ldquo;do not track&rdquo; or global privacy control, your visits aren&apos;t counted at all.</li>
            <li>your browser keeps a note of the link you arrived from for the length of your visit (session storage). it&apos;s cleared when you close the tab.</li>
          </ul>

          <h2>who sees it</h2>
          <p>only {site.name}. the site runs on cloudflare, which hosts it and stores its data. inquiries may also be copied to the email or messaging tool used to reply. nothing is sold or shared for advertising. the web designer who maintains the site receives monthly visit totals only, never inquiries or anything you typed.</p>

          <h2>how long it&apos;s kept</h2>
          <p>inquiries are kept until they&apos;re no longer needed for your booking, then deleted. if you book, your contact details, shoot, invoices and payments are kept as a client record for bookkeeping. visit records are deleted after 13 months.</p>

          <h2>your choices</h2>
          <p>email {contact} to see, correct or delete what you sent. you can also turn on global privacy control or do not track in your browser to stop your visits being counted.</p>

          <h2>other sites</h2>
          <p>links to instagram{about.instagramHandle ? ` (${about.instagramHandle})` : ''} and other sites are covered by their own privacy policies.</p>

          <h2>children</h2>
          <p>this site isn&apos;t aimed at children under 13 and doesn&apos;t knowingly collect their information. a parent or guardian should get in touch to book a shoot for a minor.</p>

          <h2>changes</h2>
          <p>if this changes, the date at the top changes with it.</p>
        </div>
      </article>
    </main>
  );
}
