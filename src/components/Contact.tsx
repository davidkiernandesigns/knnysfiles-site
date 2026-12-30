'use client';

import { animate } from 'motion';
import { motion, useTransform } from 'motion/react';
import { useCallback, useRef, useState, type ChangeEvent, type FormEvent, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { useContent } from '@/content/context';
import { todayHere } from '@/content/crm';
import { EASE, isSmall, prefersReducedMotion } from '@/lib';
import { sourceLabel } from '@/track';
import { SiteLink } from './SiteLink';
import { Chevron } from './Icons';
import { SplitTitle, useWindowOpen } from './Motion';
import { useScrollTo } from './Providers';
import { Toast } from './Toast';
import { useDrift } from './useDrift';
import { PathBar, TitleBar } from './Window';

type Errors = Partial<Record<'name' | 'email' | 'type', string>>;
const empty = { name: '', email: '', type: '', day: '', location: '', message: '', company: '' };

function validate(values: typeof empty) {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = 'enter your name';
  if (!/^\S+@\S+\.\S+$/.test(values.email)) errors.email = 'enter a valid email';
  if (!values.type) errors.type = 'choose a shoot type';
  return errors;
}

function InquiryForm({ onSent }: { onSent: () => void }) {
  const { about, projects, site } = useContent();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [unsure, setUnsure] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed'>('idle');
  const form = useRef<HTMLFormElement>(null);

  const change = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    const first = (['name', 'email', 'type'] as const).find((key) => found[key]);
    if (first) {
      form.current?.querySelector<HTMLElement>(`#f-${first}`)?.focus();
      return;
    }
    setStatus('sending');
    const ok = await fetch('/api/inquiry', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...values, day: unsure ? '' : values.day, date: unsure ? 'not sure yet' : '', source: sourceLabel() }),
    }).then((r) => r.ok, () => false);
    if (ok) onSent();
    else setStatus('failed');
  };

  const field = (name: keyof Errors) => ({
    className: `field${errors[name] ? ' bad' : ''}`,
    helper: errors[name] ? <span className="helper">{errors[name]}</span> : null,
    invalid: errors[name] ? true : undefined,
  });
  const fName = field('name');
  const fEmail = field('email');
  const fType = field('type');

  return (
    <form className="form" ref={form} onSubmit={submit} noValidate>
      <div className="form-head">
        <SplitTitle text="book a shoot" delay={0.25} />
        <p>{site.inquiryIntro}</p>
      </div>
      <div className="row">
        <div className={fName.className}>
          <label htmlFor="f-name">name</label>
          <input id="f-name" name="name" placeholder="your name" autoComplete="name" required aria-invalid={fName.invalid} value={values.name} onChange={change} />
          {fName.helper}
        </div>
        <div className={fEmail.className}>
          <label htmlFor="f-email">email</label>
          <input id="f-email" name="email" type="email" placeholder="you@email.com" autoComplete="email" required aria-invalid={fEmail.invalid} value={values.email} onChange={change} />
          {fEmail.helper}
        </div>
      </div>
      <div className="row">
        <div className={fType.className}>
          <label htmlFor="f-type">shoot type</label>
          <select id="f-type" name="type" required aria-invalid={fType.invalid} value={values.type} onChange={change}>
            <option value="" disabled>choose one</option>
            {projects.map((p) => <option key={p.slug}>{p.name}</option>)}
          </select>
          <Chevron />
          {fType.helper}
        </div>
        <div className="field">
          <label htmlFor="f-day">date</label>
          <input id="f-day" name="day" type="date" min={todayHere()} suppressHydrationWarning className={values.day ? undefined : 'is-blank'} disabled={unsure} value={unsure ? '' : values.day} onChange={change} />
          {/* iPhones show an empty date field as a blank line */}
          {!values.day && !unsure && <span className="day-hint" aria-hidden="true">pick a day</span>}
          <label className="unsure"><input type="checkbox" checked={unsure} onChange={(e) => setUnsure(e.target.checked)} /> not sure yet</label>
        </div>
      </div>
      <div className="field">
        <label htmlFor="f-location">location</label>
        <input id="f-location" name="location" placeholder="city or venue" value={values.location} onChange={change} />
      </div>
      <div className="field">
        <label htmlFor="f-message">message</label>
        <textarea id="f-message" name="message" placeholder="what are you planning?" value={values.message} onChange={change} />
      </div>
      <input className="trap" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" value={values.company} onChange={change} />
      <button className="button" type="submit" disabled={status === 'sending'}>
        {status === 'sending' ? <><span className="spinner" />sending</> : 'send inquiry'}
      </button>
      <p className="form-note">your details are only used to reply about your shoot. <SiteLink href="/privacy">privacy</SiteLink></p>
      {status === 'failed' && (
        <p className="helper" role="alert">that didn&apos;t send. try again, or dm {about.instagramHandle}.</p>
      )}
    </form>
  );
}

/* showSent: the website editor shows the thank-you screen while its steps are being written */
export function Contact({ showSent = false }: { showSent?: boolean }) {
  const { site } = useContent();
  const { ref, drift } = useDrift<HTMLElement>();
  const wallY = useTransform(drift, (q) => (q ? q * 60 * (isSmall() ? 0.35 : 1) : 0));
  const windowRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [done, setSent] = useState(false);
  const sent = done || showSent;
  const open = useWindowOpen();
  const [toast, setToast] = useState(false);
  const hideToast = useCallback(() => setToast(false), []);
  const scrollTo = useScrollTo();

  /* after the window resizes, bring it fully into view below the nav */
  const settle = () => {
    const win = windowRef.current;
    if (!win) return;
    const r = win.getBoundingClientRect();
    if (r.top >= 90 && r.bottom <= window.innerHeight) return;
    scrollTo(Math.max(0, r.top + window.scrollY - Math.max(90, (window.innerHeight - r.height) / 2)));
  };

  /* The window keeps its place and resizes between the form and the sent state. */
  const morph = (next: boolean) => {
    const win = windowRef.current;
    const section = ref.current;
    if (!win || !section) return;
    const from = { width: win.offsetWidth, height: win.offsetHeight };
    section.style.minHeight = next ? `${section.offsetHeight}px` : '';
    flushSync(() => setSent(next));
    if (next) setToast(true);
    if (next) closeRef.current?.focus({ preventScroll: true });
    else win.querySelector<HTMLElement>('#f-name')?.focus({ preventScroll: true });
    if (prefersReducedMotion()) {
      settle();
      return;
    }
    const to = { width: win.offsetWidth, height: win.offsetHeight };
    win.style.maxWidth = 'none';
    animate(
      win,
      { width: [from.width, to.width], height: [from.height, to.height] },
      { duration: 0.42, ease: EASE },
    ).then(() => {
      win.style.width = '';
      win.style.height = '';
      win.style.maxWidth = '';
      settle();
    });
  };

  return (
    <section className="contact" id="contact" ref={ref}>
      <motion.div className="contact-wall" style={{ y: wallY }} />
      <motion.div className={`window inquiry${sent ? ' sent' : ''}`} ref={windowRef} {...open}>
        <TitleBar title={sent ? 'inquiry sent' : 'new inquiry'} />
        {sent ? (
          <motion.div className={`sent-body${site.expect.steps.length ? ' has-expect' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: 0.12 }}>
            <h2>inquiry sent</h2>
            <p role="status">got it. i&apos;ll reply soon.</p>
            {site.expect.steps.length > 0 && (
              /* what happens next, written in /admin under "after an inquiry" */
              <section className="expect" aria-labelledby="expect-title">
                {site.expect.heading && <h3 id="expect-title">{site.expect.heading}</h3>}
                <ol className="expect-list">
                  {site.expect.steps.map((step, i) => (
                    <li key={i} style={{ '--i': i } as CSSProperties}>
                      <span className="expect-n" aria-hidden="true">{i + 1}</span>
                      <span className="expect-copy">
                        {step.title && <b>{step.title}</b>}
                        {step.text && <span>{step.text}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <button ref={closeRef} className="button" type="button" onClick={() => morph(false)}>close</button>
          </motion.div>
        ) : (
          <>
            <div className="inquiry-body"><InquiryForm onSent={() => morph(true)} /></div>
            <PathBar status={site.email}>{site.name}<b>›</b>new inquiry</PathBar>
          </>
        )}
      </motion.div>
      <Toast show={toast} onDone={hideToast} title={site.name} body="inquiry received. i'll reply soon." />
    </section>
  );
}
