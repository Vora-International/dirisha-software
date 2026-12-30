'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { initials } from '@/lib/format';
import { Icon } from './icon';
import { Logo } from './logo';

type Tab = { href: string; name: string; icon: string; badge?: number };
const under: Record<string, string> = {
  home: '/properties',
  tenants: '/properties',
  receipts: '/reports',
  history: '/settings',
  payments: '/reports',
  costs: '/reports',
};
/** At the bottom on a phone, at the side on a computer. The middle one is what people do most */
export function Dock({ tabs, name, bills }: { tabs: Tab[]; name: string; bills: string }) {
  const p = usePathname(),
    first = p.split('/')[1] ?? '',
    [tap, setTap] = useState({ from: '', to: '' }),
    now = tap.from === p ? tap.to : first === 'bills' ? bills : (under[first] ?? '/' + first); // the tab answers the finger, not the server
  return (
    <nav className="dock noprint" aria-label="Main">
      <Link href="/" className="logo-l" aria-label="Dirisha, first page">
        <Logo />
      </Link>
      {tabs.map((t, i) => (
        <Link
          key={t.href}
          href={t.href}
          prefetch={false}
          className={i === 2 ? 'mid' : ''}
          onClick={() => setTap({ from: p, to: t.href.split('?')[0] })}
          aria-current={now === t.href ? 'page' : undefined}
        >
          <Icon name={t.icon} />
          <span>{t.name}</span>
          {t.badge ? <em aria-label={`${t.badge} waiting`}>{t.badge}</em> : null}
        </Link>
      ))}
      <Link href="/settings" className="me" prefetch={false} aria-label={`${initials(name)} ${name}, settings`}>
        <i className="face">{initials(name)}</i>
        <span>{name}</span>
      </Link>
    </nav>
  );
}
