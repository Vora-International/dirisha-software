import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { archiveHome, saveHome } from '@/actions/homes';
import { makeBills } from '@/actions/money';
import {
  addFile,
  addTenant,
  askMove,
  forgetTenant,
  inviteTenant,
  nextCharge,
  removeFile,
  saveTenant,
} from '@/actions/tenants';
import { check, id as uuid } from '@/lib/act';
import { db } from '@/lib/db';
import { day, kes, month, monthName, num, paperNo, shortDay, today, units, wa } from '@/lib/format';
import { HOW } from '@/lib/papers';
import { homes, me, todo, type Building } from '@/lib/session';
import { SIZE, type Size } from '@/lib/types';
import { AddFile } from '@/ui/add-file';
import { Bar } from '@/ui/bar';
import { Chart } from '@/ui/chart';
import { Acts } from '@/ui/acts';
import { Due, type Tone } from '@/ui/due';
import { Issue } from '@/ui/issue';
import { Check, Choice, Field, Form, Go, Money, Row, Sheet } from '@/ui/kit';
import { Meter } from '@/ui/meter';
import { Move } from '@/ui/move';
import { Tag } from '@/ui/plate';
import { Sizes } from '@/ui/property-fields';
import { Remind } from '@/ui/remind';

type Bill = {
  id: string;
  number: number;
  period: string;
  total: number;
  water_units: number | null;
  power_units: number | null;
  rent: number;
  water: number;
  power: number;
  wifi: number;
  service: number;
  extra: number;
  void_at: string | null;
  created_at: string;
};
type Pay = {
  id: string;
  number: number;
  paid_on: string;
  amount: number;
  method: keyof typeof HOW;
  void_at: string | null;
  created_at: string;
};
type Tenancy = {
  id: string;
  name: string;
  phone: string;
  email: string;
  kin: string;
  rent: number;
  deposit: number;
  opening: number;
  damages: number;
  refunded: number;
  wifi: boolean;
  user_id: string | null;
  next_name: string;
  next_amount: number;
  start_date: string;
  end_date: string | null;
  bills: Bill[];
  payments: Pay[];
  files: { id: string; name: string; path: string; shared: boolean; created_at: string }[];
};
export const metadata: Metadata = { title: 'Home' };
const live = (x: { void_at: string | null }) => !x.void_at;
const owes = (x: Tenancy) =>
  Number(x.opening) +
  Number(x.damages) +
  Number(x.refunded) +
  x.bills.filter(live).reduce((a, b) => a + Number(b.total), 0) -
  x.payments.filter(live).reduce((a, p) => a + Number(p.amount), 0);

function Book({ x }: { x: Tenancy }) {
  const list = [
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
      name: p.method === 'deposit' ? 'From the deposit' : 'Payment',
      sub: `${paperNo('receipt', p.number)}, ${shortDay(p.paid_on)}, ${HOW[p.method]}`,
      amount: num(p.amount),
      gone: !!p.void_at,
      plus: true,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      {Number(x.refunded) ? <Row title="Given back when they left" end={num(x.refunded)} /> : null}
      {Number(x.damages) ? <Row title="Damage when they left" end={num(x.damages)} /> : null}
      {list.map((b) => (
        <Row
          key={b.href}
          href={b.href}
          title={b.name}
          sub={b.sub + (b.gone ? ', cancelled' : '')}
          gone={b.gone}
          end={<span className={b.plus ? 'grn' : ''}>{(b.plus ? '+' : '') + b.amount}</span>}
        />
      ))}
      {Number(x.opening) ? (
        <Row
          title={Number(x.opening) > 0 ? 'Owed from before' : 'Paid ahead from before'}
          end={num(Math.abs(x.opening))}
        />
      ) : null}
      {!list.length && !Number(x.opening) ? <p className="none">Bills and payments show here.</p> : null}
    </>
  );
}

export default async function Home({ params }: PageProps<'/home/[id]'>) {
  const { id } = await params,
    user = await me(),
    s = await db(),
    now = (await homes()).find((h) => h.id === id);
  if (!uuid.safeParse(id).success || !now) notFound();
  const waiting = await todo(),
    issues = waiting.issues.filter((i) => i.unit === id),
    move = waiting.moves.find((m) => m.unit === id);
  const reads = check(
      await s
        .from('readings')
        .select('id, kind, period, value, photo')
        .eq('unit_id', id)
        .order('period', { ascending: false })
        .limit(26),
    ) as { id: string; kind: 'water' | 'power'; period: string; value: number; photo: string | null }[],
    last = (k: string) => reads.find((r) => r.kind === k);
  const meters = (starts: { water: number | null; power: number | null }, has: { water: boolean; power: boolean }) =>
    has.water || has.power ? (
      <section className="card">
        <h2>Meters</h2>
        <div className="g2 flush">
          {(['water', 'power'] as const)
            .filter((k) => has[k])
            .map((k) => {
              const r = last(k),
                v = r ? Number(r.value) : Number(starts[k] ?? 0);
              return (
                <div key={k}>
                  <Meter kind={k} value={v} />
                  <p className="mcap">
                    {k === 'water' ? 'Water' : 'Electricity'}
                    <b className="num">{units(v)}</b>
                    {r ? monthName(r.period) : 'When they moved in'}
                    {r?.photo ? (
                      <>
                        ,{' '}
                        <a href={`/photo/${r.id}`} target="_blank">
                          photo
                        </a>
                      </>
                    ) : null}
                  </p>
                </div>
              );
            })}
        </div>
        <div className="btns">
          <Go href={`/readings?b=${now.building}`} kind="quiet" icon="camera">
            Enter readings
          </Go>
        </div>
      </section>
    ) : null;

  // ── a caretaker sees the person, the meters and what is broken, never the money ──
  if (!user.runs) {
    const l = check(await s.rpc('meters', { p_building: now.building, p_period: month() + '-01' })) as {
        unit: string;
        kind: string;
        last: number | null;
      }[],
      has = (k: string) => l.some((x) => x.unit === id && x.kind === k),
      start = (k: string) => l.find((x) => x.unit === id && x.kind === k)?.last ?? null;
    return (
      <>
        <Bar title={`Home ${now.label}`} sub={SIZE[now.size]} back={`/properties/${now.building}`} />
        <div className="cols">
          <div>
            <section className="card">
              <div className="bh">
                <span>
                  <h2>{now.tenant ?? 'Nobody lives here'}</h2>
                  {now.since ? <small>Since {day(now.since)}</small> : null}
                </span>
                <Tag state={now.state} />
              </div>
              {now.phone ? (
                <div className="btns">
                  <a className="btn quiet" href={`tel:${now.phone.replace(/[^\d+]/g, '')}`}>
                    Call {now.phone}
                  </a>
                </div>
              ) : null}
            </section>
            {meters({ water: start('water'), power: start('power') }, { water: has('water'), power: has('power') })}
          </div>
          <div>
            {move ? <Move m={move} money={false} /> : null}
            {issues.map((i) => (
              <Issue key={i.id} i={i} />
            ))}
            <Go href={`/issues?new=1&u=${id}`} kind="quiet" icon="warn">
              Something is broken here
            </Go>
          </div>
        </div>
      </>
    );
  }

  const [u, all] = await Promise.all([
    s
      .from('units')
      .select(
        'id, label, size, floor, rent, has_water, has_power, buildings(id, name, water_price, power_price, wifi_price)',
      )
      .eq('id', id)
      .eq('account_id', user.account.id)
      .single()
      .then(
        (r) =>
          check(r) as unknown as {
            id: string;
            label: string;
            size: Size;
            floor: number;
            rent: number;
            has_water: boolean;
            has_power: boolean;
            buildings: Pick<Building, 'id' | 'name' | 'water_price' | 'power_price' | 'wifi_price'>;
          },
      ),
    s
      .from('tenancies')
      .select(
        'id, name, phone, email, kin, rent, deposit, opening, damages, refunded, wifi, user_id, next_name, next_amount, start_date, end_date, bills(id, number, period, total, water_units, power_units, rent, water, power, wifi, service, extra, void_at, created_at), payments(id, number, paid_on, amount, method, void_at, created_at), files(id, name, path, shared, created_at)',
      )
      .eq('unit_id', id)
      .order('start_date', { ascending: false })
      .then((r) => check(r) as unknown as Tenancy[]),
  ]);
  const t = all.find((x) => x.id === now.tenancy),
    past = all.filter((x) => x !== t && x.end_date),
    owed = t ? owes(t) : 0,
    bills = t ? t.bills.filter(live).sort((a, b) => a.period.localeCompare(b.period)) : [],
    bill = bills.at(-1),
    m = month(),
    paid = t && bill ? Number(bill.total) - Math.max(0, Math.min(Number(bill.total), owed)) : 0,
    wifi = Number(u.buildings.wifi_price) > 0,
    late = now.state === 'late',
    tone: Tone = owed <= 0 ? (bill ? 'ok' : 'soon') : paid > 0 ? 'part' : late ? 'red' : 'soon';
  const line = (name: string, n: number, sub?: string) =>
    Number(n) ? <Row title={name} sub={sub} end={num(n)} /> : null;
  const fields = (x?: Tenancy) => (
    <>
      <Field label="Name" name="name" defaultValue={x?.name} placeholder="Mercy Achieng" required />
      <div className="pair">
        <Field label="Phone" name="phone" type="tel" defaultValue={x?.phone} placeholder="0712 345 678" />
        <Field label="Email" name="email" type="email" defaultValue={x?.email} hint="Bills and their login" />
      </div>
      <div className="pair">
        <Money
          label="Rent a month"
          name="rent"
          defaultValue={num(x?.rent ?? u.rent)}
          required
          hint={x ? 'Counts from the next bill' : undefined}
        />
        <Money label="Deposit held" name="deposit" defaultValue={x?.deposit} placeholder="0" />
      </div>
      <Field label="Next of kin" name="kin" defaultValue={x?.kin} placeholder="Sister, 0733 000 000" maxLength={120} />
      {wifi ? (
        <Check name="wifi" label={`Has Wi-Fi, ${kes(u.buildings.wifi_price)} a month`} defaultChecked={x?.wifi} />
      ) : null}
    </>
  );
  return (
    <>
      <Bar
        title={t ? t.name : `Home ${u.label}`}
        sub={t ? `Home ${u.label}, ${u.buildings.name}` : `${SIZE[u.size]}, ${u.buildings.name}`}
        back={`/properties/${u.buildings.id}`}
      />
      <div className="cols tri">
        <div>
          {t ? (
            <>
              <Due
                tone={tone}
                top={
                  owed < 0
                    ? 'Paid ahead'
                    : tone === 'part'
                      ? 'Left to pay'
                      : bill
                        ? `${monthName(bill.period).split(' ')[0]} rent`
                        : 'Rent'
                }
                amount={num(owed ? Math.abs(owed) : bill ? bill.total : t.rent)}
                pill={
                  owed > 0
                    ? tone === 'part'
                      ? `${num(paid)} paid`
                      : late
                        ? 'Late'
                        : 'Not yet'
                    : bill
                      ? 'Paid'
                      : 'No bill yet'
                }
              >
                <Go href={`/payments/new?t=${t.id}`} icon="plus">
                  Add payment
                </Go>
              </Due>
              <Acts
                list={[
                  t.phone ? { name: 'Call', icon: 'phone', href: `tel:${t.phone.replace(/[^\d+]/g, '')}` } : null,
                  t.phone ? { name: 'WhatsApp', icon: 'mail', href: `https://wa.me/${wa(t.phone)}` } : null,
                  { name: 'Report', icon: 'save', href: `/home/${id}/report` },
                ]}
              />
              <section className="card">
                <dl className="facts">
                  <div>
                    <dt>Moved in</dt>
                    <dd>{day(t.start_date)}</dd>
                  </div>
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
                  {t.kin ? (
                    <div>
                      <dt>Next of kin</dt>
                      <dd>{t.kin}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Deposit held</dt>
                    <dd className="num">{kes(t.deposit)}</dd>
                  </div>
                  <div>
                    <dt>Own login</dt>
                    <dd>{t.user_id ? 'Yes' : 'Not yet'}</dd>
                  </div>
                  {t.end_date ? (
                    <div>
                      <dt>Leaves</dt>
                      <dd>{day(t.end_date)}</dd>
                    </div>
                  ) : null}
                </dl>
                <div className="btns noprint">
                  <Sheet label="Edit" title={t.name} icon="edit">
                    <Form action={saveTenant} label="Save">
                      <input type="hidden" name="id" value={t.id} />
                      {fields(t)}
                    </Form>
                  </Sheet>
                </div>
                {!t.user_id && t.email ? (
                  <div className="btns noprint">
                    <Form action={inviteTenant} label="Invite to their own login" kind="quiet">
                      <input type="hidden" name="id" value={t.id} />
                    </Form>
                  </div>
                ) : null}
              </section>
              <section className="card">
                <h2>{bill ? `Bill for ${monthName(bill.period)}` : 'No bill yet'}</h2>
                {bill ? (
                  <>
                    {line('Rent', bill.rent, monthName(bill.period))}
                    {line('Water', bill.water, `${units(bill.water_units ?? 0)} units`)}
                    {line('Electricity', bill.power, `${units(bill.power_units ?? 0)} units`)}
                    {line('Wi-Fi', bill.wifi)}
                    {line('Service charge', bill.service)}
                    {line('Other', bill.extra)}
                    {paid > 0 && owed > 0 ? (
                      <Row title="Paid so far" end={<span className="grn">−{num(paid)}</span>} />
                    ) : null}
                    {owed > Number(bill.total) ? (
                      <Row title="From before" end={num(owed - Number(bill.total))} />
                    ) : null}
                  </>
                ) : null}
                {Number(t.next_amount) ? (
                  <p className="note">
                    On the next bill: {t.next_name}, {kes(t.next_amount)}
                  </p>
                ) : null}
                <div className="btns noprint">{owed > 0 ? <Remind ids={[t.id]} label="Remind" /> : null}</div>
                <div className="btns noprint">
                  {bill?.period.startsWith(m) ? null : (
                    <Form action={makeBills} kind="quiet" label={`Make the ${monthName(m).split(' ')[0]} bill`}>
                      <input type="hidden" name="building" value={u.buildings.id} />
                      <input type="hidden" name="period" value={m} />
                      <input type="hidden" name="unit" value={u.id} />
                    </Form>
                  )}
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
                </div>
              </section>
            </>
          ) : (
            <section className="card empty-state">
              <h2>Nobody lives here</h2>
              <p>Rent is {kes(u.rent)} a month.</p>
              <Sheet label="Add a tenant" title="Who moves in?" kind="y" icon="plus">
                <Form action={addTenant} label="Add tenant">
                  <input type="hidden" name="unit_id" value={u.id} />
                  {fields()}
                  <Field label="Moved in on" name="start_date" type="date" defaultValue={today()} required />
                  {u.has_water || u.has_power ? (
                    <div className="pair">
                      {u.has_water ? (
                        <Money
                          label="Water meter now"
                          name="water_start"
                          defaultValue={last('water') ? Number(last('water')!.value) : ''}
                        />
                      ) : null}
                      {u.has_power ? (
                        <Money
                          label="Electricity meter now"
                          name="power_start"
                          defaultValue={last('power') ? Number(last('power')!.value) : ''}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  <Money label="Owes from before" name="opening" placeholder="0" hint="Leave empty if nothing" />
                  <Check name="invite" label="Invite them to their own login" defaultChecked />
                </Form>
              </Sheet>
            </section>
          )}
          {move ? <Move m={move} money /> : null}
        </div>
        <div>
          {meters({ water: null, power: null }, { water: u.has_water, power: u.has_power })}
          {bills.length > 1 ? (
            <>
              {bills.some((b) => Number(b.water_units)) ? (
                <section className="card">
                  <h2>Water, units</h2>
                  <Chart
                    title="Water"
                    c={{
                      type: 'bars',
                      as: 'n',
                      labels: bills.slice(-6).map((b) => b.period.slice(0, 7)),
                      series: [
                        { name: 'Water', tone: 'blue', values: bills.slice(-6).map((b) => Number(b.water_units ?? 0)) },
                      ],
                    }}
                  />
                </section>
              ) : null}
              {bills.some((b) => Number(b.power_units)) ? (
                <section className="card">
                  <h2>Electricity, units</h2>
                  <Chart
                    title="Electricity"
                    c={{
                      type: 'bars',
                      as: 'n',
                      labels: bills.slice(-6).map((b) => b.period.slice(0, 7)),
                      series: [
                        {
                          name: 'Electricity',
                          tone: 'lamp',
                          values: bills.slice(-6).map((b) => Number(b.power_units ?? 0)),
                        },
                      ],
                    }}
                  />
                </section>
              ) : null}
            </>
          ) : null}
          {issues.map((i) => (
            <Issue key={i.id} i={i} />
          ))}
        </div>
        <div>
          {t ? (
            <>
              <section className="card">
                <h2>Contract and files</h2>
                {t.files.map((f) => (
                  <Row
                    key={f.id}
                    icon="file"
                    title={
                      <a href={`/file?p=${encodeURIComponent(f.path)}`} target="_blank">
                        {f.name}
                      </a>
                    }
                    sub={`${shortDay(f.created_at)}, ${f.shared ? 'the tenant sees it' : 'only you see it'}`}
                    end={
                      <Sheet label="Remove" title={`Remove ${f.name}?`} kind="linkbtn">
                        <Form action={removeFile} label="Remove the file" kind="danger">
                          <p>It is deleted for good.</p>
                          <input type="hidden" name="id" value={f.id} />
                        </Form>
                      </Sheet>
                    }
                  />
                ))}
                {t.files.length ? null : <p className="none">Keep the contract here, or a copy of the ID.</p>}
                <Sheet label="Add a file" title="Add a file" icon="plus">
                  <AddFile action={addFile} id={t.id} />
                </Sheet>
              </section>
              <section className="card">
                <h2>Bills and payments</h2>
                <Book x={t} />
              </section>
            </>
          ) : null}
          {past.length ? (
            <section className="card">
              <h2>Lived here before</h2>
              {past.map((x) => (
                <details key={x.id}>
                  <summary>
                    <span>
                      <strong>{x.name}</strong>
                      <small>
                        {shortDay(x.start_date)} to {shortDay(x.end_date!)}
                      </small>
                    </span>
                    <b>{owes(x) > 0 ? `${num(owes(x))} open` : 'Settled'}</b>
                  </summary>
                  <Book x={x} />
                  <div className="btns">
                    {owes(x) > 0 ? (
                      <Go href={`/payments/new?t=${x.id}`} kind="quiet" icon="plus">
                        Add payment
                      </Go>
                    ) : null}
                    {user.owns && x.name !== 'Former tenant' ? (
                      <Sheet label="Forget this person" title={`Forget ${x.name}?`}>
                        <Form action={forgetTenant} label="Remove their details" kind="danger">
                          <p>
                            Use this when a former tenant asks for it. Their name, phone, email and files go for good.
                            The sums stay in your books.
                          </p>
                          <input type="hidden" name="id" value={x.id} />
                        </Form>
                      </Sheet>
                    ) : null}
                  </div>
                </details>
              ))}
            </section>
          ) : null}
          <section className="card noprint">
            <h2>This home</h2>
            <div className="btns">
              <Sheet label="Edit home" title={`Home ${u.label}`} icon="edit">
                <Form action={saveHome} label="Save">
                  <input type="hidden" name="id" value={u.id} />
                  <div className="pair">
                    <Field label="Name" name="label" defaultValue={u.label} required maxLength={20} />
                    <Choice label="Kind of home" name="size" defaultValue={u.size}>
                      <Sizes />
                    </Choice>
                  </div>
                  <div className="pair">
                    <Money
                      label="Usual rent"
                      name="rent"
                      defaultValue={num(u.rent)}
                      required
                      hint="For the next tenant"
                    />
                    <Field
                      label="Floor, 0 is the ground"
                      name="floor"
                      type="number"
                      min={0}
                      max={60}
                      defaultValue={u.floor}
                      required
                    />
                  </div>
                  <Check name="has_water" label="Has a water meter" defaultChecked={u.has_water} />
                  <Check name="has_power" label="Has an electricity meter" defaultChecked={u.has_power} />
                </Form>
              </Sheet>
              <Go href={`/issues?new=1&u=${u.id}`} kind="quiet" icon="warn">
                Report a repair
              </Go>
              {t && !t.end_date && !move ? (
                <Sheet label="Moving out" title={`${t.name} moves out`} icon="out">
                  <Form action={askMove} label="Plan it">
                    <p>
                      The home is checked first. Then you settle the deposit of {kes(t.deposit)}, and the home is free.
                    </p>
                    <input type="hidden" name="id" value={t.id} />
                    <Field
                      label="Last day"
                      name="leave_on"
                      type="date"
                      defaultValue={today()}
                      min={t.start_date}
                      required
                    />
                    <Field
                      label="Why?"
                      name="why"
                      placeholder="New job in Nakuru"
                      maxLength={200}
                      hint="You can leave it empty"
                    />
                  </Form>
                </Sheet>
              ) : null}
              {!t ? (
                <Sheet label="Remove home" title={`Remove ${u.label}?`}>
                  <Form action={archiveHome} label="Remove" kind="danger">
                    <p>It leaves your list. Its old bills stay in your reports.</p>
                    <input type="hidden" name="id" value={u.id} />
                  </Form>
                </Sheet>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
