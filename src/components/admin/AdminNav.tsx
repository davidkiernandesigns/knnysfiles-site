'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DkMark } from './DkMark';

/* one stroke weight and size for every icon in the sidebar */
const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="side-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const icons = {
  overview: <Icon><rect x="3" y="3" width="6" height="6" rx="1.5" /><rect x="11" y="3" width="6" height="6" rx="1.5" /><rect x="3" y="11" width="6" height="6" rx="1.5" /><rect x="11" y="11" width="6" height="6" rx="1.5" /></Icon>,
  inquiries: <Icon><path d="M3 11.5 5 4.5h10l2 7" /><path d="M3 11.5V16h14v-4.5h-4.2a2.8 2.8 0 0 1-5.6 0z" /></Icon>,
  content: <Icon><rect x="3" y="4" width="14" height="12" rx="1.5" /><circle cx="7.5" cy="8.5" r="1.3" /><path d="m4 15 4.5-4.5 3 3 2-2L17 15" /></Icon>,
  invoices: <Icon><path d="M5 2.5h10v15l-2.5-1.5-2.5 1.5-2.5-1.5L5 17.5z" /><path d="M8 7h4M8 10h4" /></Icon>,
  site: <Icon><path d="M11 3h6v6" /><path d="M17 3 9.5 10.5" /><path d="M15 12v4H4V5h4" /></Icon>,
  logout: <Icon><path d="M8 4H4v12h4" /><path d="M12 6.5 15.5 10 12 13.5" /><path d="M15.5 10H8" /></Icon>,
  menu: <Icon><path d="M3 6h14M3 10h14M3 14h14" /></Icon>,
  close: <Icon><path d="m5 5 10 10M15 5 5 15" /></Icon>,
};

type Counts = { fresh: number; overdue: number };

const links: { href: string; label: keyof typeof icons; count?: (c: Counts) => { n: number; tone: string; label: string } | null }[] = [
  { href: '/admin', label: 'overview' },
  { href: '/admin/inquiries', label: 'inquiries', count: (c) => (c.fresh ? { n: c.fresh, tone: 'new', label: `${c.fresh} new` } : null) },
  { href: '/admin/content', label: 'content' },
  { href: '/admin/invoices', label: 'invoices', count: (c) => (c.overdue ? { n: c.overdue, tone: 'overdue', label: `${c.overdue} overdue` } : null) },
];

const isCurrent = (pathname: string, href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));

export function AdminNav({ fresh, overdue, name }: Counts & { name: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const side = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.replace('/admin/login');
    router.refresh();
  };

  /* the phone menu closes when a page opens, and on escape */
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    side.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  const counts = { fresh, overdue };
  const current = links.find((l) => isCurrent(pathname, l.href))?.label ?? (pathname.startsWith('/admin/studio') ? 'studio' : '');

  return (
    <>
      {/* phones and small tablets: a slim bar with the menu button */}
      <header className="adm-bar">
        <button ref={toggle} type="button" className="side-toggle" aria-label="menu" aria-expanded={open} aria-controls="adm-side" onClick={() => setOpen(true)}>
          {icons.menu}
          {fresh > 0 && <span className="side-dot" aria-hidden="true" />}
        </button>
        <b className="adm-bar-name">{name}</b>
        <span className="adm-bar-page">{current}</span>
      </header>

      <div className={`side-scrim${open ? ' is-open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />

      <aside ref={side} id="adm-side" className={`adm-side${open ? ' is-open' : ''}`} aria-label="admin">
        <div className="side-brand">
          <b>{name}</b>
          <span>admin</span>
          <button type="button" className="side-close" aria-label="close menu" onClick={() => { setOpen(false); toggle.current?.focus(); }}>{icons.close}</button>
        </div>

        <nav className="side-nav" aria-label="admin sections">
          {links.map((l) => {
            const c = l.count?.(counts);
            return (
              <Link key={l.href} href={l.href} className="side-link" aria-current={isCurrent(pathname, l.href) ? 'page' : undefined}>
                {icons[l.label]}
                <span>{l.label}</span>
                {c && <em className={`side-count side-count--${c.tone}`} aria-label={c.label}>{c.n}</em>}
              </Link>
            );
          })}

          <p className="side-label">your web designer</p>
          <Link href="/admin/studio" className="side-link side-link--dk" aria-current={pathname === '/admin/studio' ? 'page' : undefined}>
            <DkMark className="side-ico side-ico--dk" />
            <span>david kiernan designs</span>
          </Link>
        </nav>

        <div className="side-foot">
          <a className="side-link" href="/" target="_blank" rel="noopener">{icons.site}<span>view site</span></a>
          <button type="button" className="side-link" onClick={logout}>{icons.logout}<span>log out</span></button>
        </div>
      </aside>
    </>
  );
}
