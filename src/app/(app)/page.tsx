import Link from '@/ui/link';
import { makeBills } from '@/app/actions';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { day, kes, month, monthName, num, step, today } from '@/lib/format';
import { building, me } from '@/lib/session';
import { Form, Go, Send } from '@/ui/kit';
import { Icon } from '@/ui/icon';
import { Picker } from '@/ui/picker';

type Row = {
  unit_id: string;
  label: string;
  unit_rent: number;
  tenancy_id: string | null;
  tenant: string | null;
  phone: string;
  email: string;
  bill_id: string | null;
  bill_number: number;
  total: number;
  sent_at: string | null;
  owed: number;
  state: 'empty' | 'open' | 'paid' | 'part' | 'due';
};
const SAY = { empty: 'Empty', open: 'No bill yet', paid: 'Paid', part: 'Part paid', due: 'Due' } as const;

export default async function Homes({ searchParams }: PageProps<'/'>) {
  const q = await searchParams,
    m = month(q.m as string),
    user = await me(),
    { all, now } = await building(q.b as string),
    s = await db();
  const [rows, reads] = await Promise.all([
    s.rpc('month_view', { p_building: now.id, p_period: m + '-01' }).then((r) => check(r) as Row[]),
    s
      .from('units')
      .select('id, has_water, has_power, readings(kind)')
      .eq('building_id', now.id)
      .is('archived_at', null)
      .eq('readings.period', m + '-01')
      .then(
        (r) =>
          check(r) as unknown as { id: string; has_water: boolean; has_power: boolean; readings: { kind: string }[] }[],
      ),
  ]);
  const by = (x: Row['state']) => rows.filter((r) => r.state === x),
    billed = rows.filter((r) => r.bill_id),
    paid = by('paid').length;
  const total = billed.reduce((a, r) => a + Number(r.total), 0),
    left = billed.reduce((a, r) => a + Math.min(Math.max(Number(r.owed), 0), Number(r.total)), 0);
  const got = new Map(reads.map((u) => [u.id, u])),
    lacks = by('open').filter((r) => {
      const u = got.get(r.unit_id);
      return (
        u &&
        ((u.has_water && Number(now.water_price) > 0 && !u.readings.some((x) => x.kind === 'water')) ||
          (u.has_power && Number(now.power_price) > 0 && !u.readings.some((x) => x.kind === 'power')))
      );
    });
  const ready = by('open').length - lacks.length,
    unsent = billed.filter((r) => !r.sent_at && r.email),
    owe = rows.filter((r) => r.state === 'due' || r.state === 'part'),
    at = `?b=${now.id}&m=${m}`,
    late = m + '-' + String(now.due_day).padStart(2, '0') < today();
  return (
    <>
      <Picker all={all} building={now.id} month={m} path="/" />
      <section className="head">
        <h1>
          {billed.length ? (
            <>
              {paid} of {billed.length} <em>{billed.length === 1 ? 'home' : 'homes'} paid</em>
            </>
          ) : rows.some((r) => r.tenancy_id) ? (
            <>
              {monthName(m)} <em>is ready to bill</em>
            </>
          ) : (
            <>
              {rows.length} homes, <em>waiting for tenants</em>
            </>
          )}
        </h1>
        {billed.length ? (
          <>
            <p className="sum num">
              {kes(total - left)} in{left ? <>, {kes(left)} to come</> : ', and that is everything'}
            </p>
            <progress max={total || 1} value={total - left} aria-label="Collected" />
          </>
        ) : null}
      </section>
      {user.runs && !rows.some((r) => r.tenancy_id) && rows.length ? (
        <section className="card next">
          <div>
            <h2>Who lives here?</h2>
            <p>Add your tenants once. Their bills use it every month.</p>
          </div>
          <Go href={`/tenants/new?b=${now.id}`}>Add tenants</Go>
        </section>
      ) : null}
      {lacks.length ? (
        <section className="card next">
          <div>
            <h2>Read the meters</h2>
            <p>
              {lacks.length} {lacks.length === 1 ? 'home needs' : 'homes need'} a reading for {monthName(m)}.
            </p>
          </div>
          <Go href={`/readings${at}`} icon="meter">
            Enter readings
          </Go>
        </section>
      ) : null}
      {user.runs && ready > 0 ? (
        <section className="card next">
          <div>
            <h2>Make the bills</h2>
            <p>
              {ready} {ready === 1 ? 'home is' : 'homes are'} ready. Rent, water and electricity go on one bill.
            </p>
          </div>
          <Form action={makeBills} label={`Make ${ready} ${ready === 1 ? 'bill' : 'bills'}`}>
            <input type="hidden" name="building" value={now.id} />
            <input type="hidden" name="period" value={m} />
          </Form>
        </section>
      ) : null}
      {user.runs && unsent.length ? (
        <section className="card next">
          <div>
            <h2>Send the bills</h2>
            <p>
              {unsent.length} {unsent.length === 1 ? 'tenant gets' : 'tenants get'} an email with the bill and a PDF.
            </p>
          </div>
          <Send kind="bill" ids={unsent.map((r) => r.bill_id!)} label={`Send ${unsent.length} by email`} />
        </section>
      ) : null}
      <section className="wins" aria-label="Homes">
        {rows.map((r, i) => (
          <Link key={r.unit_id} href={`/home/${r.unit_id}?m=${m}`} className={'winbox ' + r.state}>
            <span className={`glass w${i % 15}`}>
              <i />
            </span>
            <strong>{r.label}</strong>
            <small>{r.state === 'part' ? `${num(r.owed)} left` : SAY[r.state]}</small>
          </Link>
        ))}
      </section>
      {owe.length ? (
        <section>
          <h2 className="gap">
            Still to pay{late ? <em>, due {day(m + '-' + String(now.due_day).padStart(2, '0'))}</em> : null}
          </h2>
          <ul className="list">
            {owe.map((r) => (
              <li key={r.unit_id}>
                <Link href={`/home/${r.unit_id}?m=${m}`}>
                  <span>
                    <strong>{r.tenant}</strong>
                    <small>Home {r.label}</small>
                  </span>
                  <b className="num">{kes(r.owed)}</b>
                  <Icon name="right" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {m > today().slice(0, 7) ? null : (
        <p className="also noprint">
          <Link href={`/?b=${now.id}&m=${step(m, 1)}`}>Prepare {monthName(step(m, 1))}</Link>
        </p>
      )}
    </>
  );
}
