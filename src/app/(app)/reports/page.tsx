import type { Metadata } from 'next';
import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { kes, monthName, num, step, today } from '@/lib/format';
import { buildings, manager } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Go, Jump } from '@/ui/kit';
export const metadata: Metadata = { title: 'Reports' };
type T = {
  period: string;
  rent: number;
  service: number;
  water: number;
  power: number;
  extra: number;
  billed: number;
  received: number;
};
export default async function Reports({ searchParams }: PageProps<'/reports'>) {
  const q = await searchParams,
    user = await manager(),
    all = await buildings(),
    b = all.find((x) => x.id === q.b)?.id ?? null,
    s = await db(),
    now = today().slice(0, 7),
    from = step(now, -11);
  const [t, owe] = await Promise.all([
    s
      .rpc('month_totals', { p_account: user.account.id, p_building: b, p_from: from + '-01', p_to: now + '-01' })
      .then((r) => check(r) as T[]),
    s.rpc('balances', { p_account: user.account.id }).then((r) =>
      (
        check(r) as {
          tenancy_id: string;
          unit_id: string;
          building_id: string;
          label: string;
          tenant: string;
          balance: number;
          building: string;
        }[]
      )
        .filter((x) => Number(x.balance) > 0 && (!b || x.building_id === b))
        .sort((x, y) => Number(y.balance) - Number(x.balance)),
    ),
  ]);
  const used = t.filter((r, i) => !i || t.slice(i).some((x) => Number(x.billed) || Number(x.received)));
  const sum = (k: keyof T) => t.reduce((a, r) => a + Number(r[k]), 0),
    top = Math.max(1, ...t.map((r) => Math.max(Number(r.billed), Number(r.received)))),
    last = t[0],
    out = owe.reduce((a, x) => a + Number(x.balance), 0);
  return (
    <>
      <div className="picker noprint">
        <strong>Reports</strong>
        {all.length > 1 ? (
          <Jump
            label="Building"
            value={`/reports${b ? `?b=${b}` : ''}`}
            options={[
              { value: '/reports', label: 'All buildings' },
              ...all.map((x) => ({ value: `/reports?b=${x.id}`, label: x.name })),
            ]}
          />
        ) : null}
      </div>
      <section className="head">
        <h1 className="num">
          {kes(sum('received'))} <em>in twelve months</em>
        </h1>
        <p className="sum num">
          {kes(sum('billed'))} billed, {kes(out)} still to come
        </p>
      </section>
      {used.length > 1 ? (
        <section className="chart" aria-hidden="true">
          <svg viewBox="0 0 600 180" preserveAspectRatio="none">
            {[...t].reverse().map((r, i) => (
              <g key={r.period}>
                <rect
                  className="b"
                  x={i * 50 + 9}
                  width="15"
                  y={180 - (Number(r.billed) / top) * 175}
                  height={(Number(r.billed) / top) * 175}
                  rx="3"
                />
                <rect
                  className="r"
                  x={i * 50 + 26}
                  width="15"
                  y={180 - (Number(r.received) / top) * 175}
                  height={(Number(r.received) / top) * 175}
                  rx="3"
                />
              </g>
            ))}
          </svg>
          <div>
            {[...t].reverse().map((r) => (
              <span key={r.period}>{monthName(r.period).slice(0, 3)}</span>
            ))}
          </div>
          <p>
            <i className="b" />
            Billed
            <i className="r" />
            Received
          </p>
        </section>
      ) : null}
      <div className="scroll" tabIndex={0} role="region" aria-label="Month by month">
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Rent</th>
              <th>Water</th>
              <th>Electricity</th>
              <th>Other</th>
              <th>Billed</th>
              <th>Received</th>
            </tr>
          </thead>
          <tbody className="num">
            {used.map((r) => (
              <tr key={r.period}>
                <td>{monthName(r.period)}</td>
                <td>{num(r.rent)}</td>
                <td>{num(r.water)}</td>
                <td>{num(r.power)}</td>
                <td>{num(Number(r.service) + Number(r.extra))}</td>
                <td>{num(r.billed)}</td>
                <td>{num(r.received)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="num">
            <tr>
              <td>Total</td>
              <td>{num(sum('rent'))}</td>
              <td>{num(sum('water'))}</td>
              <td>{num(sum('power'))}</td>
              <td>{num(sum('service') + sum('extra'))}</td>
              <td>{num(sum('billed'))}</td>
              <td>{num(sum('received'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <section className="card">
        <h2>Rental tax for {monthName(last.period).split(' ')[0]}</h2>
        <p className="big num">
          {kes(Number(last.rent) * 0.075)}
          <small>7.5% of the {kes(last.rent)} rent you billed</small>
        </p>
        <p className="soft">
          A guide for homes let by a person or company resident in Kenya earning KSh 288,000 to 15 million a year in
          rent. KRA counts the rent you received. You file it yourself on iTax.
        </p>
      </section>
      <section>
        <h2 className="gap">Still to pay</h2>
        <ul className="list">
          {owe.map((x) => (
            <li key={x.tenancy_id}>
              <Link href={`/home/${x.unit_id}`}>
                <span>
                  <strong>{x.tenant}</strong>
                  <small>
                    {all.length > 1 ? x.building + ', home ' : 'Home '}
                    {x.label}
                  </small>
                </span>
                <b className="num">{kes(x.balance)}</b>
                <Icon name="right" />
              </Link>
            </li>
          ))}
          {!owe.length ? <li className="none">Everyone has paid.</li> : null}
        </ul>
      </section>
      <section className="noprint">
        <h2 className="gap">Take your records with you</h2>
        <p className="soft">Files for Excel or Google Sheets.</p>
        <div className="row">
          {(['bills', 'payments', 'tenants', 'readings'] as const).map((k) => (
            <Go key={k} href={`/export/${k}`} kind="quiet" icon="file" out>
              {k[0].toUpperCase() + k.slice(1)}
            </Go>
          ))}
        </div>
      </section>
    </>
  );
}
