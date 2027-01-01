import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { day, hello, monthName, today } from '@/lib/format';
import { buildings, homes, me, todo } from '@/lib/session';
import { ISSUE } from '@/lib/types';
import type { Meter } from './readings/readings';
import { Bar } from '@/ui/bar';
import { Find } from '@/ui/find';
import { Go, Row } from '@/ui/kit';
import { Move } from '@/ui/move';

export async function CaretakerHome() {
  const m = await me(),
    all = await buildings(),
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
    rooms = read.reduce((a, r) => a + r.rooms.length, 0),
    next = read.find((r) => r.left.length);
  return (
    <>
      <Bar
        title={`${hello()}, ${m.name.split(' ')[0]}`}
        sub={
          left
            ? `${left} ${left === 1 ? 'home' : 'homes'} left to read`
            : open.length
              ? `${open.length} ${open.length === 1 ? 'repair' : 'repairs'} to look at`
              : 'All done for today. Asante'
        }
      />
      <Find homes={live} names={Object.fromEntries(all.map((b) => [b.id, b.name]))} money={false}>
        <div className="cols">
          <div>
            {all.length ? (
              <section className="card">
                <small>Meters for {monthName(period)}</small>
                {rooms ? (
                  <p className="big num">
                    {rooms - left} of {rooms}
                  </p>
                ) : (
                  <p className="big">Nothing to read</p>
                )}
                <div className="list">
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
                </div>
                {next ? (
                  <div className="btns">
                    <Go href={`/readings?b=${next.b.id}`} kind="y" icon="camera">
                      Read the meters
                    </Go>
                  </div>
                ) : null}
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
            <div className="head">
              <h2>Repairs</h2>
              <Link href="/issues">See all</Link>
            </div>
            <div className="card">
              {open.slice(0, 5).map((i) => (
                <Row
                  key={i.id}
                  href="/issues"
                  icon="tool"
                  tone={i.state === 'sent' ? 'late' : 'part'}
                  title={i.body}
                  sub={`${ISSUE[i.kind]}, home ${i.label}`}
                  end={<span className={'tag ' + i.state}>{i.state === 'sent' ? 'New' : 'Seen'}</span>}
                />
              ))}
              {open.length ? null : <p className="none">Nothing is broken. Today is {day(today())}.</p>}
            </div>
          </div>
        </div>
      </Find>
    </>
  );
}
