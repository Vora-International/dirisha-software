import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { kes, monthName, num, units } from '@/lib/format';
import { tenant } from '@/lib/session';
import { Bar } from '@/ui/bar';
import Link from '@/ui/link';
export const metadata: Metadata = { title: 'Usage' };
const NAME = { water: 'Water', power: 'Electricity' } as const;
/** What a tenant used, month by month */
export default async function Usage({ searchParams }: PageProps<'/usage'>) {
  const { my } = await tenant(),
    has = (['water', 'power'] as const).filter((k) => (k === 'water' ? my.has_water : my.has_power)),
    k = (await searchParams).k === 'power' && my.has_power ? 'power' : (has[0] ?? 'water');
  if (!has.length) redirect('/');
  const l = my.bills
      .filter((b) => b[k] != null)
      .map((b) => ({
        id: b.id,
        month: monthName(b.period),
        n: Number(b[k]),
        cost: Number(k === 'water' ? b.water_cost : b.power_cost),
      })),
    [now, last] = l,
    more = now && last ? now.n - last.n : 0;
  return (
    <>
      <Bar title="Usage" />
      <div className="slim">
        {has.length > 1 ? (
          <nav className="seg dark-on" aria-label="Meter">
            {has.map((x) => (
              <Link key={x} href={`/usage?k=${x}`} aria-current={x === k ? 'page' : undefined}>
                {NAME[x]}
              </Link>
            ))}
          </nav>
        ) : null}
        {now ? (
          <>
            <section className="card used">
              <p>{now.month}</p>
              <p className="big num">
                {units(now.n)} <span>units</span>
              </p>
              <p>{kes(now.cost)}</p>
              {last ? (
                <p className={more > 0 ? 'half' : 'good'}>
                  {more === 0
                    ? `The same as ${last.month.split(' ')[0]}`
                    : `${units(Math.abs(more))} ${more > 0 ? 'more' : 'less'} than ${last.month.split(' ')[0]}`}
                </p>
              ) : null}
            </section>
            {l.length > 1 ? (
              <section className="card">
                <h2>Earlier</h2>
                {l.slice(1).map((x) => (
                  <div className="or" key={x.id}>
                    <span>
                      <strong>{x.month}</strong>
                    </span>
                    <span>
                      <b className="num">{units(x.n)} units</b>
                      <small>KSh {num(x.cost)}</small>
                    </span>
                  </div>
                ))}
              </section>
            ) : null}
          </>
        ) : (
          <div className="card empty-state">
            <h2>Nothing measured yet</h2>
            <p>Your first reading shows up here with your first bill.</p>
          </div>
        )}
      </div>
    </>
  );
}
