import 'server-only';
import { cache } from 'react';
import { hello, today } from './format';
import { homes, me } from './session';

const many = (n: number) => `${n} ${n === 1 ? 'home' : 'homes'}`;
/** Good afternoon, Peter. And the one thing that matters today */
export const greet = cache(async () => {
  const m = await me(),
    hi = `${hello()}, ${m.name.split(' ')[0]}`;
  if (!m.runs) return { hi, sub: m.account.name, toBill: [] as string[] };
  const l = await homes(),
    lived = l.filter((h) => h.tenant),
    owe = lived.filter((h) => (h.owed ?? 0) > 0).length,
    toBill = lived
      .filter((h) => !(h.billed ?? '').startsWith(today().slice(0, 7)) && (h.since ?? '') <= today())
      .map((h) => h.id);
  return {
    hi,
    toBill,
    sub: owe
      ? `${many(owe)} left to pay`
      : toBill.length
        ? `${many(toBill.length)} to bill`
        : lived.length
          ? 'Everyone has paid'
          : m.account.name,
  };
});
