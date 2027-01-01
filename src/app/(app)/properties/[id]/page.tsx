import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { makeBills } from '@/actions/money';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { month, monthName, num, today, units } from '@/lib/format';
import { sum } from '@/lib/report';
import { buildings, homes, me } from '@/lib/session';
import { KIND } from '@/lib/types';
import type { Meter } from '../../readings/readings';
import { Bar } from '@/ui/bar';
import { Form, Go, Row, Send } from '@/ui/kit';
import { Picker } from '@/ui/picker';
import { Street } from '@/ui/street';
export const metadata: Metadata = { title: 'Property' };

type Bill = {
  id: string;
  unit_id: string;
  total: number;
  water_units: number | null;
  power_units: number | null;
  sent_at: string | null;
  tenancies: { email: string };
};
/** From meters to money for one month: read, make the bills, send them */
async function Bills({ id, m }: { id: string; m: string }) {
  const s = await db(),
    [meters, bills, live] = await Promise.all([
      s
        .rpc('meters', { p_building: id, p_period: m + '-01' })
        .then((r) => check(r) as (Meter & { value: number | null })[]),
      s
        .from('bills')
        .select('id, unit_id, total, water_units, power_units, sent_at, tenancies(email)')
        .eq('building_id', id)
        .eq('period', m + '-01')
        .is('void_at', null)
        .then((r) => check(r) as unknown as Bill[]),
      homes(),
    ]);
  const b = (await buildings()).find((x) => x.id === id)!,
    lived = live.filter((h) => h.building === id && h.tenancy && (h.since ?? '9') < m + '-32'),
    wants = meters.filter((x) => (x.kind === 'water' ? Number(b.water_price) : Number(b.power_price)) > 0),
    open = lived.filter((h) => !bills.some((x) => x.unit_id === h.id)),
    lacks = open.filter((h) => wants.some((x) => x.unit === h.id && x.value == null)),
    ready = open.length - lacks.length,
    unsent = bills.filter((x) => !x.sent_at && x.tenancies.email);
  return (
    <section className="card">
      <Picker all={[{ id, name: 'Bills' }]} building={id} month={m} path={`/properties/${id}`} />
      <Row
        title="Made"
        sub={
          bills.length
            ? wants.length
              ? `Water ${units(sum(bills, (x) => x.water_units ?? 0))}, electricity ${units(sum(bills, (x) => x.power_units ?? 0))} units`
              : 'Rent only'
            : `None for ${monthName(m)} yet`
        }
        end={`${bills.length} of ${lived.length}`}
      />
      {bills.length ? <Row title="Together" end={num(sum(bills, (x) => x.total))} /> : null}
      {lacks.length ? (
        <Row
          href={`/readings?b=${id}&m=${m}`}
          icon="meter"
          title={`${lacks.length} ${lacks.length === 1 ? 'home needs' : 'homes need'} a reading`}
          sub={`Home ${lacks
            .slice(0, 8)
            .map((h) => h.label)
            .join(', ')}`}
        />
      ) : null}
      {ready > 0 ? (
        <div className="btns">
          <Form action={makeBills} label={`Make ${ready} ${ready === 1 ? 'bill' : 'bills'}`} kind="y">
            <input type="hidden" name="building" value={id} />
            <input type="hidden" name="period" value={m} />
          </Form>
        </div>
      ) : null}
      {unsent.length ? (
        <div className="btns">
          <Send kind="bill" ids={unsent.map((x) => x.id)} label={`Send ${unsent.length} by email`} />
        </div>
      ) : null}
      {!lived.length ? <p className="none">Add tenants first. Then their bills start here.</p> : null}
      {lived.length && !open.length && !unsent.length ? (
        <p className="good">
          Everything is made{bills.some((x) => x.sent_at) ? ' and sent' : ''} for {monthName(m)}.
        </p>
      ) : null}
    </section>
  );
}

export default async function Property({ params, searchParams }: PageProps<'/properties/[id]'>) {
  const { id } = await params,
    user = await me(),
    b = (await buildings()).find((x) => x.id === id);
  if (!b) notFound();
  const l = (await homes()).filter((h) => h.building === id),
    late = sum(l, (h) => h.late ?? 0),
    owed = sum(l, (h) => Math.max(0, h.owed ?? 0)),
    empty = l.filter((h) => h.state === 'empty').length,
    bare = empty === l.length;
  return (
    <>
      <Bar title={b.name} sub={[KIND[b.kind], b.place].filter(Boolean).join(', ')} back="/properties" />
      {user.runs && bare ? (
        <div className="card start">
          <h2>Who lives here?</h2>
          <p>Add your tenants. Then the bills start here.</p>
          <Go href={`/tenants/new?b=${id}`} kind="y" icon="plus">
            Add tenants
          </Go>
        </div>
      ) : user.runs ? (
        <div className="kpis">
          <div>
            <small>Rent a month</small>
            <strong className="num">{num(sum(l, (h) => (h.tenant ? (h.rent ?? 0) : 0)))}</strong>
            <small>
              {empty ? `${num(sum(l, (h) => (h.tenant ? 0 : (h.rent ?? 0))))} more if full` : 'Every home is taken'}
            </small>
          </div>
          <div>
            <small>Still to come</small>
            <strong className={'num ' + (owed ? 'redt' : 'grn')}>{num(owed)}</strong>
            <small>{late ? `${num(late)} is late` : 'Nothing is late'}</small>
          </div>
          <div>
            <small>Homes lived in</small>
            <strong className="num">
              {l.length - empty} of {l.length}
            </strong>
            <small>{empty ? `${empty} empty` : 'All taken'}</small>
          </div>
          <div>
            <small>Moving out</small>
            <strong className="num">{l.filter((h) => h.moving).length}</strong>
            <small>{l.find((h) => h.moving) ? `Home ${l.find((h) => h.moving)!.label}` : 'Nobody'}</small>
          </div>
        </div>
      ) : null}
      <Street kind={b.kind} homes={l} money={user.runs} />
      {user.runs ? (
        <div className="cols">
          {bare ? null : <Bills id={id} m={month((await searchParams).m as string) ?? today().slice(0, 7)} />}
          <section className="card noprint">
            <Row
              href={`/properties/${id}/edit`}
              icon="sliders"
              title="Prices, payment and reminders"
              sub="Water, electricity, Wi-Fi, till or paybill"
            />
            {empty && !bare ? (
              <Row
                href={`/tenants/new?b=${id}`}
                icon="user"
                title="Add tenants"
                sub={`${empty} ${empty === 1 ? 'home is' : 'homes are'} empty`}
              />
            ) : null}
            <Row href={`/reports?b=${id}`} icon="chart" title="Reports" sub="Only this property" />
          </section>
        </div>
      ) : (
        <p>
          Paid means the landlord has confirmed it
          {b.pay_number
            ? `. The only number that counts is ${b.pay_kind === 'paybill' ? 'paybill' : b.pay_kind === 'till' ? 'till' : 'phone'} ${b.pay_number}`
            : ''}
          .
        </p>
      )}
      {bare || !(Number(b.water_price) || Number(b.power_price)) ? null : (
        <div className="btns phone">
          <Go href={`/readings?b=${id}`} kind="quiet" icon="camera">
            Read the meters
          </Go>
        </div>
      )}
    </>
  );
}
