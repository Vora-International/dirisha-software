import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { monthName, today } from '@/lib/format';
import { buildings, homes, todo } from '@/lib/session';
import { ISSUE } from '@/lib/types';
import type { Meter } from './readings/readings';
import { Bar } from '@/ui/bar';
import { Find } from '@/ui/find';
import { Go, Row } from '@/ui/kit';
import { Move } from '@/ui/move';

export async function CaretakerHome() {
  const all = await buildings(),
    t = await todo(),
    live = await homes(),
    s = await db(),
    period = today().slice(0, 7);
  const read = await Promise.all(
    all.map(async (b) => {
      const l = check(await s.rpc('meters', { p_building: b.id, p_period: period + '-01' })) as Meter[],
        rooms = [...new Set(l.filter((x) => x.who !== 'Empty').map((x) => x.unit))].map((u) =>
          l.filter((x) => x.unit === u),
        );
      return { b, rooms, left: rooms.filter((h) => h.some((x) => x.value === null || x.value === '')) };
    }),
  );
  const open = t.issues.filter((i) => i.state !== 'done'),
    left = read.reduce((a, r) => a + r.left.length, 0),
    next = read.find((r) => r.left.length);
  return (
    <>
      <Bar
        title="Today"
        who={left ? `${left} ${left === 1 ? 'home' : 'homes'} left to read` : 'All meters are read'}
        sub={((n) => (n ? `${n} ${n === 1 ? 'thing' : 'things'} to do` : 'All done. Asante'))(
          read.filter((r) => r.left.length).length + open.length + t.moves.length,
        )}
      />
      <Find homes={live} names={Object.fromEntries(all.map((b) => [b.id, b.name]))} money={false}>
        <div className="cols">
          <div>
            {next ? (
              <section className="nightcard">
                <p>Meters, {next.b.name}</p>
                <p className="big num">
                  {next.left.length} <span>{next.left.length === 1 ? 'home' : 'homes'} left to read</span>
                </p>
                <Go href={`/readings?b=${next.b.id}`} kind="y">
                  Start with {next.left[0][0].label}
                </Go>
                <small>
                  {next.rooms.length - next.left.length} of {next.rooms.length} read
                </small>
              </section>
            ) : null}
            {all.length > 1 || (all.length && !next) ? (
              <section className="card">
                <h2>{monthName(period).split(' ')[0]} meters</h2>
                {read.map(({ b, rooms, left }) => (
                  <Row
                    key={b.id}
                    href={`/readings?b=${b.id}`}
                    title={b.name}
                    sub={
                      !rooms.length
                        ? live.some((h) => h.building === b.id && h.state !== 'empty')
                          ? 'No meters'
                          : 'No tenants yet'
                        : left.length
                          ? `Next is home ${left[0][0].label}`
                          : 'All read'
                    }
                    end={
                      rooms.length ? (
                        <span className={'tag ' + (left.length ? 'part' : 'done')}>
                          {left.length ? `${left.length} left` : 'Done'}
                        </span>
                      ) : undefined
                    }
                  />
                ))}
              </section>
            ) : null}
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
            <div className="card">
              <div className="hh">
                <h2>Repairs</h2>
                <Link className="btn s quiet" href="/issues">
                  See all
                </Link>
              </div>
              {open.slice(0, 5).map((i) => (
                <Row
                  key={i.id}
                  href="/issues"
                  title={i.body}
                  sub={`${ISSUE[i.kind]}, home ${i.label}`}
                  end={<span className={'tag ' + i.state}>{i.state === 'sent' ? 'New' : 'Seen'}</span>}
                />
              ))}
              {open.length ? null : <p className="none">Nothing is broken.</p>}
            </div>
            {all.length ? (
              <div className="card">
                <Row
                  href="/properties"
                  icon="build"
                  title="All homes"
                  sub={`${live.length} in ${all.length === 1 ? all[0].name : `${all.length} places`}`}
                />
              </div>
            ) : null}
          </div>
        </div>
      </Find>
    </>
  );
}
