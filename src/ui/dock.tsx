'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { initials } from '@/lib/format';
import { Icon, Solid } from './icon';
import { Logo } from './logo';

type Tab = { href: string; name: string; icon: string; badge?: number };
/** Floats at the bottom on a phone, runs along the top on a computer */
export function Dock({
  tabs,
  name,
  under,
  me,
}: {
  tabs: Tab[];
  name: string;
  /** Pages without a place in the menu, and the place they belong to */
  under: Record<string, string>;
  me: string;
}) {
  const p = usePathname(),
    first = p.split('/')[1] ?? '',
    [tap, setTap] = useState({ from: '', to: '' }),
    now = tap.from === p ? tap.to : (under[first] ?? '/' + first), // the tab answers the finger, not the server
    at = tabs.findIndex((t) => t.href === now);
  return (
    <nav className="dock noprint" aria-label="Main">
      <Link href="/" className="logo-l" aria-label="Dirisha, first page">
        <Logo />
      </Link>
      {at < 0 || tabs[at].icon === 'plus' ? null : <i className={`at n${at}`} />}
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          prefetch={false}
          className={'tab ' + (t.icon === 'plus' ? 'mid' : t.icon === 'bell' ? 'ring' : '')}
          onClick={() => setTap({ from: p, to: t.href })}
          aria-current={now === t.href ? 'page' : undefined}
        >
          <b className="glyph">
            <Icon name={t.icon} />
            {t.icon === 'plus' ? null : <Solid name={t.icon} />}
          </b>
          <span>{t.name}</span>
          {t.badge ? <em aria-label={`${t.badge} waiting`}>{t.badge > 9 ? '9+' : t.badge}</em> : null}
        </Link>
      ))}
      <Link href={me} className="me" prefetch={false} aria-label={`${initials(name)} ${name}, settings`}>
        <i className="face">{initials(name)}</i>
      </Link>
    </nav>
  );
}
