'use client';
import { useState, type ReactNode } from 'react';
import type { HomeNow } from '@/lib/types';
import { homeRow } from './home-row';

/** Homes that fit the words: a tenant, a home, a phone number or a property. An exact home number comes first */
export function search(homes: HomeNow[], names: Record<string, string>, q: string) {
  const low = q.trim().toLowerCase(),
    digits = low.replace(/[\s+-]/g, '').replace(/^(254|0)(?=\d{3})/, '');
  if (!low) return [];
  return homes
    .filter(
      (h) =>
        `${h.label} ${h.tenant ?? ''} ${names[h.building]}`.toLowerCase().includes(low) ||
        (/^\d{3,}$/.test(digits) && (h.phone ?? '').replace(/\D/g, '').includes(digits)),
    )
    .sort((a, b) => Number(b.label.toLowerCase() === low) - Number(a.label.toLowerCase() === low));
}
/** Finds a tenant, a home, a phone number or a property while you type. The words never leave the phone */
export function Find({
  homes,
  names,
  money,
  children,
}: {
  homes: HomeNow[];
  names: Record<string, string>;
  money: boolean;
  children: ReactNode;
}) {
  const [q, setQ] = useState(''),
    low = q.trim(),
    found = search(homes, names, q);
  return (
    <>
      <input
        type="search"
        className="in on-bg search"
        aria-label="Find a tenant, a home or a phone number"
        placeholder="Find a tenant or a home"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {low ? (
        <div className="card" role="status">
          {found.slice(0, 40).map((h) => homeRow(h, money, names[h.building]))}
          {found.length ? null : <p className="none">Nobody and no home by that name.</p>}
        </div>
      ) : (
        children
      )}
    </>
  );
}
