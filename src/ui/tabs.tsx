'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Icon } from './icon';
const T = [
  ['/', 'Homes', 'homes', false],
  ['/readings', 'Readings', 'meter', false],
  ['/payments', 'Payments', 'money', true],
  ['/reports', 'Reports', 'chart', true],
  ['/settings', 'Settings', 'gear', false],
] as const;
const under: Record<string, string> = {
  '/home': '/',
  '/bills': '/',
  '/tenants': '/',
  '/receipts': '/payments',
  '/buildings': '/settings',
  '/history': '/settings',
};
export function Tabs({ runs }: { runs: boolean }) {
  const p = usePathname(),
    first = '/' + (p.split('/')[1] ?? ''),
    [tap, setTap] = useState({ from: '', to: '' }),
    now = tap.from === p ? tap.to : (under[first] ?? first); // the tab answers the finger, not the server
  return (
    <nav className="tabs" aria-label="Main">
      {T.filter((t) => runs || !t[3]).map(([href, name, icon]) => (
        <Link
          key={href}
          href={href}
          onClick={() => setTap({ from: p, to: href })}
          prefetch={href !== '/readings'}
          aria-current={now === href ? 'page' : undefined}
        >
          <Icon name={icon} />
          <span>{name}</span>
        </Link>
      ))}
    </nav>
  );
}
