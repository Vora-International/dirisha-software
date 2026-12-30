import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { day, monthName, today } from '@/lib/format';
import { buildings, me, todo } from '@/lib/session';
import type { Meter } from './readings/readings';
import { Bar } from '@/ui/bar';
import { Issue } from '@/ui/issue';
import { Go } from '@/ui/kit';
import { Move } from '@/ui/move';

export async function CaretakerHome() {
  const m = await me(),
    all = await buildings(),
    t = await todo(),
    s = await db(),
    period = today().slice(0, 7);
  const read = await Promise.all(
    all.map(async (b) => {
      const l = check(await s.rpc('meters', { p_building: b.id, p_period: period + '-01' })) as Meter[],
        homes = [...new Set(l.filter((x) => x.who !== 'Empty').map((x) => x.unit))].map((u) =>
          l.filter((x) => x.unit === u),
        );
      return { b, homes, left: homes.filter((h) => h.some((x) => x.value === null || x.value === '')) };
    }),
  );
  const open = t.issues.filter((i) => i.state !== 'done');
  return (
    <>
      <Bar title={`Hello, ${m.name.split(' ')[0]}`} sub={m.account.name} />
      <div className="cols">
        <div>
          {read.map(({ b, homes, left }) => (
            <section className="card" key={b.id}>
              <small>
                Meters for {monthName(period)}, {b.name}
              </small>
              <p className="big num">
                {homes.length - left.length} of {homes.length}
              </p>
              <p>
                {!homes.length
                  ? 'No tenants yet.'
                  : left.length
                    ? `Next is home ${left[0][0].label}`
                    : 'All homes are read. Thank you.'}
              </p>
              <div className="pips" aria-hidden="true">
                {homes.map((h) => (
                  <i key={h[0].unit} className={left.includes(h) ? '' : 'on'} />
                ))}
              </div>
              <div className="btns">
                <Go href={`/readings?b=${b.id}`} kind={left.length ? 'y' : 'quiet'} icon="camera">
                  {left.length ? 'Read the meters' : 'See the readings'}
                </Go>
              </div>
            </section>
          ))}
          {all.length ? null : (
            <div className="card">
              <p className="none">There is no property yet. The owner adds it.</p>
            </div>
          )}
        </div>
        <div>
          {t.moves.length ? (
            <>
              <div className="head">
                <h2>Homes to check</h2>
              </div>
              {t.moves.map((x) => (
                <Move key={x.id} m={x} money={false} />
              ))}
            </>
          ) : null}
          <div className="head">
            <h2>Repairs</h2>
            <Link href="/issues">See all</Link>
          </div>
          {open.slice(0, 3).map((i) => (
            <Issue key={i.id} i={i} />
          ))}
          {open.length ? null : (
            <div className="card">
              <p className="none">Nothing is broken. Today is {day(today())}.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
