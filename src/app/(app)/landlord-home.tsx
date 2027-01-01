import Link from '@/ui/link';
import { removeChart } from '@/actions/money';
import { check } from '@/lib/act';
import { books, latest } from '@/lib/books';
import { db } from '@/lib/db';
import { hello, monthName, num, step, today } from '@/lib/format';
import { explore, monthly, split, sum, unusual, view, type Spec } from '@/lib/report';
import { arrived, buildings, homes, me, todo } from '@/lib/session';
import { ISSUE, KIND, type Building, type HomeNow } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Front } from '@/ui/front';
import { Go, Row } from '@/ui/kit';
import { Money } from '@/ui/money';
import { SavedChart } from '@/ui/saved-chart';

const whole = (n: number) => num(Math.round(n));
const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
export const PropertyCard = ({ b, l }: { b: Building; l: HomeNow[] }) => {
  const late = l.reduce((a, h) => a + (h.late ?? 0), 0),
    owed = l.reduce((a, h) => a + Math.max(0, h.owed ?? 0), 0),
    billed = l.reduce((a, h) => a + Math.max(h.total ?? 0, Math.max(0, h.owed ?? 0)), 0),
    got = Math.max(0, billed - owed);
  return (
    <Link className="card pc" href={`/properties/${b.id}`}>
      <span className="pt">
        <i
          className={
            'shot ' + (b.kind === 'mansions' ? 'ma' : b.kind === 'apartments' || b.kind === 'flats' ? 'fa' : 'bu')
          }
        />
        <span>
          <strong className="h3">{b.name}</strong>
          <small>{[KIND[b.kind], b.place].filter(Boolean).join(', ')}</small>
          <small>
            {l.filter((h) => h.tenant).length} of {many(l.length, 'home')} lived in
          </small>
        </span>
      </span>
      <span className="tri3">
        <span>
          <small>Collected</small>
          <b className="num grn">{whole(got)}</b>
        </span>
        <span>
          <small>Not yet</small>
          <b className={'num ' + (owed - late ? 'redt' : '')}>{whole(owed - late)}</b>
        </span>
        <span>
          <small>Late</small>
          <b className={'num ' + (late ? 'red' : '')}>{whole(late)}</b>
        </span>
      </span>
    </Link>
  );
};

export async function LandlordHome() {
  const m = await me(),
    all = await buildings(),
    first = m.name.split(' ')[0];
  if (!all.length)
    return (
      <>
        <Bar title={`${hello()}, ${first}`} sub={m.account.name} />
        <div className="card empty-state">
          <h2>Add your first property</h2>
          <p>
            A house, a few bungalows or a block of flats. It takes about a minute, and everything else starts from
            there.
          </p>
          <Go href="/properties/new" kind="y" icon="plus">
            Add a property
          </Go>
        </div>
      </>
    );
  const now = today().slice(0, 7),
    [k, l, t, saved] = await Promise.all([
      books(step(now, -5)),
      homes(),
      todo(),
      (await db())
        .from('charts')
        .select('id, name, spec')
        .eq('account_id', m.account.id)
        .order('created_at')
        .then((r) => check(r) as { id: string; name: string; spec: Spec }[]),
    ]);
  const month = latest(k),
    f = { b: '', kind: '', size: '' },
    v = view(k, { ...f, from: month, to: month }),
    six = view(k, { ...f, from: step(month, -5), to: month }),
    s = split(v);
  // the money of this month, day by day, up to today
  const ids = new Set(v.bills.map((b) => b.id)),
    parts = k.parts.filter((p) => ids.has(p[0])),
    end = k.today,
    begin = [parts[0]?.[1] ?? end, month + '-01'].sort()[0],
    days: [string, number][] = [];
  const from = Math.max(Date.parse(begin), Date.parse(end) - 45 * 864e5) - 864e5;
  for (let d = Math.min(from, Date.parse(end) - 864e5); d <= Date.parse(end); d += 864e5) {
    const day = new Date(d).toISOString().slice(0, 10);
    days.push([
      day,
      sum(
        parts.filter((p) => p[1] <= day),
        (p) => p[2],
      ),
    ]);
  }
  const money = (await arrived()).length;
  const owe = l.filter((h) => (h.owed ?? 0) > 0).length,
    odd = unusual(six).slice(0, 4),
    open = t.issues.filter((i) => i.state !== 'done'),
    noBill = l.filter(
      (h) => h.tenant && !(h.billed ?? '').startsWith(month < now ? now : month) && (h.since ?? '') <= today(),
    ),
    lived = l.filter((h) => h.tenant).length,
    bare = !k.bills.length && !money && !t.proofs.length && !t.moves.length && !open.length, // nothing to add up yet
    next = monthName(month < now ? now : month).split(' ')[0];
  return (
    <>
      <Bar
        title={`${hello()}, ${first}`}
        sub={
          !lived
            ? monthName(month)
            : owe
              ? owe === 1
                ? 'Only one home is left to pay'
                : `${owe} homes are left to pay`
              : noBill.length
                ? `${many(noBill.length, 'home')} to bill`
                : 'Everyone has paid'
        }
      />
      <Front
        places={all.map((b) => ({ id: b.id, name: b.name, kind: b.kind }))}
        homes={l}
        bill={{ ids: noBill.map((h) => h.id), month: next }}
      >
        {bare ? null : (
          <div className="dash">
            <div className="d4">
              <Money
                month={monthName(month)}
                billed={s.billed}
                got={s.got}
                not={s.not}
                late={s.late}
                days={days}
                six={monthly(six)}
              />
            </div>
            <section className="d2">
              <div className="head">
                <h2>To do</h2>
                <Link href="/todo">See all</Link>
              </div>
              <div className="card">
                {money ? (
                  <Row
                    href="/todo"
                    icon="money"
                    title={many(money, 'payment') + ' without a home'}
                    sub="M-Pesa says it is there. Say whose it is"
                  />
                ) : null}
                {t.proofs.length ? (
                  <Row
                    href="/todo"
                    icon="money"
                    title={many(t.proofs.length, 'payment') + ' to confirm'}
                    sub="Tenants sent proof"
                  />
                ) : null}
                {t.moves.length ? (
                  <Row
                    href="/todo"
                    icon="out"
                    title={many(t.moves.length, 'tenant') + ' moving out'}
                    sub="Deposit to agree"
                  />
                ) : null}
                {open.length ? (
                  <Row
                    href="/issues"
                    icon="warn"
                    title={many(open.length, 'repair') + ' open'}
                    sub={`${ISSUE[open[0].kind]}: ${open[0].body.slice(0, 60)}`}
                  />
                ) : null}
                {noBill.length ? (
                  <Row
                    href={all.length === 1 ? `/properties/${all[0].id}` : '/properties'}
                    icon="file"
                    title={many(noBill.length, 'home') + ' to bill'}
                    sub={`For ${monthName(month < now ? now : month)}`}
                  />
                ) : null}
                {!lived ? (
                  <Row href="/tenants/new" icon="user" title="Add your tenants" sub="All homes on one page" />
                ) : null}
                {money || t.proofs.length || t.moves.length || open.length || noBill.length || !lived ? null : (
                  <p className="none">Nothing waits for you.</p>
                )}
              </div>
            </section>
            <div className="d6 kpis">
              <Link href="/reports?r=owe">
                <small>Not yet</small>
                <strong className={'num ' + (s.not ? 'redt' : '')}>{whole(s.not)}</strong>
                <small>{many(l.filter((h) => h.state === 'due' || h.state === 'part').length, 'home')}</small>
              </Link>
              <Link href="/reports?r=owe">
                <small>Late</small>
                <strong className={'num ' + (s.late ? 'red' : '')}>{whole(sum(l, (h) => h.late ?? 0))}</strong>
                <small>{many(l.filter((h) => h.state === 'late').length, 'home')}</small>
              </Link>
              <Link href="/reports?r=homes">
                <small>Homes lived in</small>
                <strong className="num">
                  {lived} of {l.length}
                </strong>
                <small>{l.length - lived ? `${l.length - lived} empty` : 'All taken'}</small>
              </Link>
              <Link href="/reports?r=cost">
                <small>Left after costs</small>
                <strong className="num">{whole(s.got - s.costs)}</strong>
                <small>{whole(s.costs)} in costs</small>
              </Link>
            </div>
            {saved.map((c) => (
              <div className="d3" key={c.id}>
                <SavedChart card={{ ...explore(six, c.spec), title: c.name }} id={c.id} remove={removeChart} />
              </div>
            ))}
            <section className="d6">
              <div className="head">
                <h2>Properties</h2>
                <Link href="/properties">See all</Link>
              </div>
              <div className="tiles">
                {all.slice(0, 3).map((b) => (
                  <PropertyCard key={b.id} b={b} l={l.filter((h) => h.building === b.id)} />
                ))}
              </div>
            </section>
            <section className="d6">
              <div className="head">
                <h2>Using more than usual</h2>
                <Link href="/reports?r=use">See all</Link>
              </div>
              <div className="card">
                {odd.map((o) => (
                  <Row
                    key={o.u + o.kind}
                    href={`/home/${o.u}`}
                    icon={o.kind === 'Water' ? 'drop' : 'bolt'}
                    title={`Home ${six.unit(o.u).label}, ${o.kind.toLowerCase()}`}
                    sub={`${num(o.now)} units, usually ${num(o.usual)}`}
                    end={<span className="tag late">+{o.more}%</span>}
                  />
                ))}
                {odd.length ? null : <p className="none">All homes are as usual.</p>}
              </div>
            </section>
          </div>
        )}
      </Front>
    </>
  );
}
