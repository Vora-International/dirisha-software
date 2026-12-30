import type { Metadata } from 'next';
import Link from '@/ui/link';
import { notFound } from 'next/navigation';
import {
  addTenant,
  archiveHome,
  endTenancy,
  forgetTenant,
  makeBills,
  nextCharge,
  saveHome,
  saveTenant,
} from '@/app/actions';
import { check, id as uuid } from '@/lib/act';
import { db } from '@/lib/db';
import { day, kes, month, monthName, num, paperNo, shortDay, today, units, wa } from '@/lib/format';
import { me, type Building } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Check, Field, Form, Go, Money, Sheet } from '@/ui/kit';

type Bill = {
  id: string;
  number: number;
  period: string;
  total: number;
  void_at: string | null;
  sent_at: string | null;
  created_at: string;
  due_on: string;
};
type Pay = { id: string; number: number; paid_on: string; amount: number; void_at: string | null; created_at: string };
type Tenancy = {
  id: string;
  name: string;
  phone: string;
  email: string;
  rent: number;
  deposit: number;
  opening: number;
  next_name: string;
  next_amount: number;
  start_date: string;
  end_date: string | null;
  bills: Bill[];
  payments: Pay[];
};
export const metadata: Metadata = { title: 'Home' };

export default async function Home({ params, searchParams }: PageProps<'/home/[id]'>) {
  const { id } = await params,
    m = month((await searchParams).m as string),
    user = await me(),
    s = await db();
  if (!uuid.safeParse(id).success) notFound();
  const u = check(
    await s
      .from('units')
      .select('id, label, rent, has_water, has_power, archived_at, buildings(id, name, water_price, power_price)')
      .eq('id', id)
      .eq('account_id', user.account.id)
      .maybeSingle(),
  ) as unknown as {
    id: string;
    label: string;
    rent: number;
    has_water: boolean;
    has_power: boolean;
    buildings: Pick<Building, 'id' | 'name' | 'water_price' | 'power_price'>;
  } | null;
  if (!u) notFound();
  const [all, reads] = await Promise.all([
    s
      .from('tenancies')
      .select(
        'id, name, phone, email, rent, deposit, opening, next_name, next_amount, start_date, end_date, bills(id, number, period, total, void_at, sent_at, created_at, due_on), payments(id, number, paid_on, amount, void_at, created_at)',
      )
      .eq('unit_id', id)
      .order('start_date', { ascending: false })
      .then((r) => check(r) as Tenancy[]),
    s
      .from('readings')
      .select('id, kind, period, value, photo')
      .eq('unit_id', id)
      .order('period', { ascending: false })
      .limit(24)
      .then((r) => check(r) as { id: string; kind: string; period: string; value: number; photo: string | null }[]),
  ]);
  const t = all.find((x) => !x.end_date || x.end_date >= today()),
    past = all.filter((x) => x !== t),
    live = (x: { void_at: string | null }) => !x.void_at;
  const owes = (x: Tenancy) =>
    Number(x.opening) +
    x.bills.filter(live).reduce((a, b) => a + Number(b.total), 0) -
    x.payments.filter(live).reduce((a, p) => a + Number(p.amount), 0);
  const bill = t?.bills.find((b) => b.period.startsWith(m) && !b.void_at),
    owed = t ? owes(t) : 0,
    months = [...new Set(reads.map((r) => r.period))].slice(0, 12);
  const book = (x: Tenancy) =>
    [
      ...x.bills.map((b) => ({
        at: b.created_at,
        href: `/bills/${b.id}`,
        name: `Bill for ${monthName(b.period)}`,
        sub: paperNo('bill', b.number),
        amount: num(b.total),
        gone: !!b.void_at,
        plus: false,
      })),
      ...x.payments.map((p) => ({
        at: p.created_at,
        href: `/receipts/${p.id}`,
        name: 'Payment',
        sub: `${paperNo('receipt', p.number)}, ${shortDay(p.paid_on)}`,
        amount: num(p.amount),
        gone: !!p.void_at,
        plus: true,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at));
  const Book = ({ x }: { x: Tenancy }) => {
    const list = book(x);
    return (
      <ul className="list">
        {list.map((b) => (
          <li key={b.href} className={b.gone ? 'gone' : ''}>
            <Link href={b.href}>
              <span>
                <strong>{b.name}</strong>
                <small>
                  {b.sub}
                  {b.gone ? ', cancelled' : ''}
                </small>
              </span>
              <b className={'num ' + (b.plus ? 'in' : '')}>
                {b.plus ? '+' : ''}
                {b.amount}
              </b>
              <Icon name="right" />
            </Link>
          </li>
        ))}
        {Number(x.opening) ? (
          <li>
            <div>
              <span>
                <strong>From before Dirisha</strong>
              </span>
              <b className="num">{num(x.opening)}</b>
            </div>
          </li>
        ) : null}
        {!list.length && !Number(x.opening) ? <li className="none">Bills and payments show here.</li> : null}
      </ul>
    );
  };
  return (
    <>
      <p className="back noprint">
        <Link href={`/?b=${u.buildings.id}&m=${m}`}>
          <Icon name="left" />
          {u.buildings.name}
        </Link>
      </p>
      <section className={'hero ' + (t ? (owed > 0 ? 'dark' : 'lit') : 'dark')}>
        <div>
          <small>Home {u.label}</small>
          <h1>{t ? t.name : 'Empty'}</h1>
          {t ? (
            <p className="big num">
              {owed > 0 ? kes(owed) : owed < 0 ? kes(-owed) : 'Paid'}
              <small>{owed > 0 ? 'to pay' : owed < 0 ? 'paid in advance' : 'nothing to pay'}</small>
            </p>
          ) : (
            <p>Rent {kes(u.rent)} a month</p>
          )}
        </div>
      </section>
      {user.runs ? (
        <div className="row acts noprint">
          {t ? (
            <>
              <Go href={`/payments?add=1&t=${t.id}`} icon="plus">
                Add payment
              </Go>
              {bill ? (
                <Go href={`/bills/${bill.id}`} kind="quiet" icon="file">
                  {monthName(m).split(' ')[0]} bill
                </Go>
              ) : (
                <Form action={makeBills} kind="quiet" label={`Make ${monthName(m).split(' ')[0]} bill`}>
                  <input type="hidden" name="building" value={u.buildings.id} />
                  <input type="hidden" name="period" value={m} />
                  <input type="hidden" name="unit" value={u.id} />
                </Form>
              )}
              {t.phone ? (
                <Go href={`https://wa.me/${wa(t.phone)}`} kind="quiet" icon="phone" out>
                  WhatsApp
                </Go>
              ) : null}
            </>
          ) : (
            <Sheet label="Add tenant" title={`Who moves into ${u.label}?`} kind="" icon="plus">
              <Form action={addTenant} label="Add tenant">
                <input type="hidden" name="unit_id" value={u.id} />
                <Field label="Name" name="name" placeholder="Mercy Achieng" required />
                <Field label="Phone" name="phone" type="tel" placeholder="0712 345 678" />
                <Field label="Email" name="email" type="email" hint="Bills and receipts go here" />
                <div className="pair">
                  <Money label="Rent a month" name="rent" defaultValue={u.rent} required />
                  <Money label="Deposit held" name="deposit" placeholder="0" />
                </div>
                <Field label="Moved in on" name="start_date" type="date" defaultValue={today()} required />
                {u.has_water || u.has_power ? (
                  <div className="pair">
                    {u.has_water ? <Money label="Water meter now" name="water_start" /> : null}
                    {u.has_power ? <Money label="Electricity meter now" name="power_start" /> : null}
                  </div>
                ) : null}
                <Money label="Owes from before" name="opening" placeholder="0" hint="Leave empty if nothing" />
              </Form>
            </Sheet>
          )}
        </div>
      ) : null}
      {t ? (
        <>
          <section>
            <h2 className="gap">Bills and payments</h2>
            <Book x={t} />
          </section>
          <section>
            <h2 className="gap">Tenant</h2>
            <dl className="facts">
              <div>
                <dt>Rent</dt>
                <dd className="num">{kes(t.rent)}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{t.phone ? <a href={`tel:${t.phone.replace(/[^\d+]/g, '')}`}>{t.phone}</a> : 'Not added'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{t.email || 'Not added'}</dd>
              </div>
              <div>
                <dt>Deposit</dt>
                <dd className="num">{kes(t.deposit)}</dd>
              </div>
              <div>
                <dt>Since</dt>
                <dd>{day(t.start_date)}</dd>
              </div>
              {t.end_date ? (
                <div>
                  <dt>Leaves</dt>
                  <dd>{day(t.end_date)}</dd>
                </div>
              ) : null}
              {Number(t.next_amount) ? (
                <div>
                  <dt>On the next bill</dt>
                  <dd className="num">
                    {t.next_name}, {kes(t.next_amount)}
                  </dd>
                </div>
              ) : null}
            </dl>
            {user.runs ? (
              <div className="row noprint">
                <Sheet label="Edit" title={t.name} icon="edit">
                  <Form action={saveTenant} label="Save">
                    <input type="hidden" name="id" value={t.id} />
                    <Field label="Name" name="name" defaultValue={t.name} required />
                    <Field label="Phone" name="phone" type="tel" defaultValue={t.phone} />
                    <Field label="Email" name="email" type="email" defaultValue={t.email} />
                    <div className="pair">
                      <Money
                        label="Rent a month"
                        name="rent"
                        defaultValue={t.rent}
                        required
                        hint="Counts from the next bill"
                      />
                      <Money label="Deposit held" name="deposit" defaultValue={t.deposit} />
                    </div>
                  </Form>
                </Sheet>
                <Sheet label="One-off charge" title="Add to the next bill" icon="plus">
                  <Form action={nextCharge} label="Save">
                    <input type="hidden" name="id" value={t.id} />
                    <Field
                      label="What is it for?"
                      name="next_name"
                      placeholder="Broken window"
                      defaultValue={t.next_name}
                      required
                    />
                    <Money
                      label="Amount"
                      name="next_amount"
                      defaultValue={Number(t.next_amount) || ''}
                      required
                      hint="Use a minus to take money off. 0 removes it."
                    />
                  </Form>
                </Sheet>
                {!t.end_date ? (
                  <Sheet label="Moving out" title={`${t.name} moves out`}>
                    <Form action={endTenancy} label="Save the last day" kind="danger">
                      <p className="soft">
                        {owed > 0 ? `${kes(owed)} is still to pay. ` : ''}The history stays. The home is free from this
                        day.
                      </p>
                      <input type="hidden" name="id" value={t.id} />
                      <Field label="Last day" name="end_date" type="date" defaultValue={today()} required />
                    </Form>
                  </Sheet>
                ) : null}
              </div>
            ) : null}
          </section>
        </>
      ) : null}
      {months.length ? (
        <section>
          <h2 className="gap">Meter readings</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  {u.has_water ? <th>Water</th> : null}
                  {u.has_power ? <th>Electricity</th> : null}
                </tr>
              </thead>
              <tbody>
                {months.map((p) => {
                  const cell = (k: string) => {
                    const r = reads.find((x) => x.period === p && x.kind === k);
                    return (
                      <td key={k} className="num">
                        {r ? (
                          <>
                            {units(r.value)}
                            {r.photo ? (
                              <a
                                className="pic"
                                href={`/photo/${r.id}`}
                                target="_blank"
                                aria-label="Photo of the meter"
                              >
                                <Icon name="camera" />
                              </a>
                            ) : null}
                          </>
                        ) : (
                          ''
                        )}
                      </td>
                    );
                  };
                  return (
                    <tr key={p}>
                      <td>{monthName(p)}</td>
                      {u.has_water ? cell('water') : null}
                      {u.has_power ? cell('power') : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {past.map((x) => (
        <section key={x.id}>
          <h2 className="gap">
            {x.name}
            <em>, until {day(x.end_date!)}</em>
          </h2>
          <p className="soft">
            {owes(x) > 0
              ? `${kes(owes(x))} still to pay`
              : owes(x) < 0
                ? `${kes(-owes(x))} to give back`
                : 'All settled'}
          </p>
          <Book x={x} />
          {user.runs && x.name !== 'Former tenant' ? (
            <div className="row noprint">
              {owes(x) > 0 ? (
                <Go href={`/payments?add=1&t=${x.id}`} kind="quiet" icon="plus">
                  Add payment
                </Go>
              ) : null}
              {user.owns ? (
                <Sheet label="Forget this person" title={`Forget ${x.name}?`}>
                  <Form action={forgetTenant} label="Remove their details" kind="danger">
                    <p className="soft">
                      Use this when a former tenant asks for it. Their name, phone and email go for good. The sums stay
                      in your books.
                    </p>
                    <input type="hidden" name="id" value={x.id} />
                  </Form>
                </Sheet>
              ) : null}
            </div>
          ) : null}
        </section>
      ))}
      {user.runs ? (
        <section className="noprint">
          <h2 className="gap">This home</h2>
          <div className="row">
            <Sheet label="Edit home" title={`Home ${u.label}`} icon="edit">
              <Form action={saveHome} label="Save">
                <input type="hidden" name="id" value={u.id} />
                <Field label="Name" name="label" defaultValue={u.label} required maxLength={20} />
                <Money label="Usual rent" name="rent" defaultValue={u.rent} required hint="For the next tenant" />
                <Check name="has_water" label="Has a water meter" defaultChecked={u.has_water} />
                <Check name="has_power" label="Has an electricity meter" defaultChecked={u.has_power} />
              </Form>
            </Sheet>
            {!t ? (
              <Sheet label="Remove home" title={`Remove ${u.label}?`}>
                <Form action={archiveHome} label="Remove" kind="danger">
                  <p className="soft">It leaves your list. Its old bills stay in your reports.</p>
                  <input type="hidden" name="id" value={u.id} />
                </Form>
              </Sheet>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
