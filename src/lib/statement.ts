import { monthName, num, shortDay } from './format';
import { cents } from './report';
import type { Sheet } from './xlsx';

type Bill = {
  period: string;
  rent: number;
  water: number;
  power: number;
  wifi: number;
  service: number;
  extra: number;
  total: number;
  void_at: string | null;
};
type Pay = { paid_on: string; amount: number; created_at: string; void_at: string | null };
/** What the report of one tenant is made from */
export type Told = {
  name: string;
  phone: string;
  opening: number;
  damages: number;
  refunded: number;
  start_date: string;
  end_date: string | null;
  bills: Bill[];
  payments: Pay[];
};
export type Line = {
  name: string;
  rent: number;
  water: number;
  power: number;
  other: number;
  total: number;
  paid: number;
  left: number;
  on: string;
};

/** Every month of one tenant. A payment covers the oldest charge first, the same way the ledger in the database does it */
export function statement(t: Told) {
  const lines: Line[] = [],
    add = (name: string, total: number, x: Partial<Line> = {}) =>
      lines.push({ name, rent: 0, water: 0, power: 0, other: 0, total, paid: 0, left: total, on: '', ...x });
  if (Number(t.opening) > 0) add('From before', Number(t.opening), { other: Number(t.opening) });
  for (const b of [...t.bills].filter((b) => !b.void_at).sort((a, b) => a.period.localeCompare(b.period)))
    add(monthName(b.period), Number(b.total), {
      rent: Number(b.rent),
      water: Number(b.water),
      power: Number(b.power),
      other: cents(Number(b.wifi) + Number(b.service) + Number(b.extra)),
    });
  if (Number(t.damages) > 0) add('Damage', Number(t.damages), { other: Number(t.damages) });
  if (Number(t.refunded) > 0) add('Given back', Number(t.refunded), { other: Number(t.refunded) });
  const came = [
    ...(Number(t.opening) < 0 ? [{ on: t.start_date, amount: -Number(t.opening) }] : []),
    ...[...t.payments]
      .filter((p) => !p.void_at)
      .sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at))
      .map((p) => ({ on: p.paid_on, amount: Number(p.amount) })),
  ];
  let ahead = 0;
  for (const p of came) {
    let rest = p.amount;
    for (const l of lines) {
      if (rest <= 0) break;
      const part = Math.min(rest, l.left);
      if (part <= 0) continue;
      l.paid = cents(l.paid + part);
      l.left = cents(l.left - part);
      l.on = p.on;
      rest = cents(rest - part);
    }
    ahead = cents(ahead + rest);
  }
  const all = (k: 'total' | 'paid' | 'left') => cents(lines.reduce((a, l) => a + l[k], 0));
  return { lines, billed: all('total'), paid: cents(all('paid') + ahead), left: all('left'), ahead };
}
/** Mercy Achieng B2 Report 2026-12-31 */
export const fileName = (name: string, label: string, today: string) =>
  `${name} ${label} Report ${today}`.replace(/[^\p{L}\p{N} .-]/gu, '').replace(/\s+/g, ' ');

export function statementSheet(name: string, where: string, t: Told): Sheet[] {
  const s = statement(t);
  return [
    {
      name: 'Payments',
      head: ['Month', 'Rent', 'Water', 'Electricity', 'Other', 'Bill', 'Paid', 'Left', 'Paid on'],
      money: [false, true, true, true, true, true, true, true, false],
      rows: s.lines.map((l) => [l.name, l.rent, l.water, l.power, l.other, l.total, l.paid, l.left, l.on]),
      foot: ['Total', '', '', '', '', s.billed, cents(s.paid - s.ahead), s.left, ''],
    },
    {
      name: 'About',
      head: ['Tenant', name],
      money: [false, true],
      rows: [
        ['Home', where],
        ['Phone', t.phone || 'Not added'],
        ['Moved in', shortDay(t.start_date)],
        ...(t.end_date ? [['Left', shortDay(t.end_date)]] : []),
        ...(s.ahead ? [['Paid ahead, KSh', num(s.ahead)]] : []),
      ],
    },
  ];
}
