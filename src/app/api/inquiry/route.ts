import { NextResponse } from 'next/server';
import { dayText, isDay } from '@/content/crm';
import { recordEvent } from '@/server/analytics';
import { clientIp } from '@/server/auth';
import { getEnv } from '@/server/env';
import { addInquiry } from '@/server/inquiries';
import { getContentForAdmin } from '@/server/content';
import { notifyInquiry } from '@/server/notify';
import { overLimit } from '@/server/rate';

const clean = (value: unknown, max = 2000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid request' }, { status: 400 });
  }

  // honeypot: real visitors never see this field, so report success and drop it
  if (clean(body.company)) return NextResponse.json({ ok: true });

  // a real person sends one or two. this stops a script from filling the inbox and the database.
  if (await overLimit('inquiry', clientIp(request), 5, 60 * 60 * 1000).catch(() => false)) {
    return NextResponse.json({ error: 'too many inquiries from here. try again in an hour, or send an email.' }, { status: 429 });
  }

  /* the form sends a real day now. a page opened before the change still sends the date as words, which are kept as typed */
  const day = isDay(body.day) ? body.day : null;
  const inquiry = {
    name: clean(body.name, 200),
    email: clean(body.email, 200),
    type: clean(body.type, 100),
    date: day ? dayText(day, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : clean(body.date, 100),
    location: clean(body.location, 200),
    message: clean(body.message),
    source: clean(body.source, 200),
  };

  if (!inquiry.name || !/^\S+@\S+\.\S+$/.test(inquiry.email) || !inquiry.type) {
    return NextResponse.json({ error: 'missing fields' }, { status: 422 });
  }

  const { webhook } = getEnv();

  // the database is the record. the webhook, if set, is an extra copy to an inbox or chat.
  const saved = await addInquiry({ ...inquiry, day }).catch((error) => {
    console.error('inquiry: could not save', error);
    return false;
  });

  if (saved) {
    await recordEvent(request, { kind: 'inquiry', path: '/', detail: inquiry.type }, clientIp(request)).catch(() => {});
    // an email to the owner, if booking emails are set up (src/server/notify.ts)
    const site = await getContentForAdmin().then((c) => c.content.site).catch(() => null);
    if (site) notifyInquiry(inquiry, site, `${new URL(request.url).origin}/admin/inquiries`);
    if (webhook) {
      await fetch(webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(inquiry) }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  if (!webhook) {
    if (process.env.NODE_ENV !== 'production') {
      console.log('inquiry (dev, not saved or delivered):', inquiry);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'inquiries are not configured' }, { status: 503 });
  }

  const delivered = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(inquiry),
  }).then((r) => r.ok, () => false);

  return delivered
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'delivery failed' }, { status: 502 });
}
