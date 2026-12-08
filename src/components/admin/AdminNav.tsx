'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { DkMark } from './DkMark';

const links = [
  { href: '/admin', label: 'overview' },
  { href: '/admin/inquiries', label: 'inquiries' },
  { href: '/admin/content', label: 'content' },
  { href: '/admin/invoices', label: 'invoices' },
];

export function AdminNav({ fresh, name }: { fresh: number; name: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.replace('/admin/login');
    router.refresh();
  };
  return (
    <header className="adm-top">
      <span className="dots" aria-hidden="true"><i /><i /><i /></span>
      <b>{name} admin</b>
      <nav aria-label="admin">
        {links.map((l) => (
          <Link key={l.href} href={l.href} aria-current={pathname === l.href || (l.href !== '/admin' && pathname.startsWith(`${l.href}/`)) ? 'page' : undefined}>
            {l.label}
            {l.href === '/admin/inquiries' && fresh > 0 ? <em>{fresh}</em> : null}
          </Link>
        ))}
        <Link href="/admin/studio" className="dk-tab" aria-current={pathname === '/admin/studio' ? 'page' : undefined}>
          <DkMark />
          <span className="long">david kiernan designs</span>
          <span className="short">studio</span>
        </Link>
      </nav>
      <span className="right">
        <a href="/" target="_blank" rel="noopener">view site</a>
        <button type="button" onClick={logout}>log out</button>
      </span>
    </header>
  );
}
