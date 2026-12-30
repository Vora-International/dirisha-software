import Link from '@/ui/link';
import { day, kes, monthName, num, today, units } from '@/lib/format';
import { tenant } from '@/lib/session';
import { ISSUE, SIZE } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Go, Row } from '@/ui/kit';
import { Meter } from '@/ui/meter';

export async function TenantHome() {
  const { my, places } = await tenant(),
    bill = my.bills[0],
    owed = Number(my.owed),
    wait = my.proofs.filter((p) => p.state === 'wait'),
    no = my.proofs.find((p) => p.state === 'no' && !my.payments.some((x) => x.at > p.at)),
    open = my.issues.filter((i) => i.state !== 'done'),
    kinds = (['water', 'power'] as const).filter((k) => (k === 'water' ? my.has_water : my.has_power));
  return (
    <>
      <Bar title={`Hello, ${my.name.split(' ')[0]}`} sub={`Home ${my.label}, ${my.building.name}`} />
      <div className="cols">
        <div>
          {my.ended && my.ended <= today() ? (
            <div className="card">
              <h2>You have moved out</h2>
              <p>Thank you for living here. Your bills and receipts stay in Bills.</p>
              {owed > 0 ? <p className="bad">{kes(owed)} is still to pay.</p> : null}
            </div>
          ) : null}
          <section className="card">
            <small>
              {owed > 0
                ? my.late > 0
                  ? `${kes(my.late)} is late`
                  : bill
                    ? `To pay by ${day(bill.due)}`
                    : 'To pay'
                : owed < 0
                  ? 'You have paid ahead'
                  : bill
                    ? `${monthName(bill.period)} is paid. Thank you`
                    : 'No bill yet'}
            </small>
            <p className="big num gap">
              <sup>KSh</sup>
              {num(owed ? Math.abs(owed) : bill ? bill.total : 0)}
            </p>
            {bill ? (
              <Row
                href={`/p/${bill.token}`}
                icon="file"
                title={`Bill for ${monthName(bill.period)}`}
                sub={Number(bill.left) > 0 ? `${kes(bill.left)} open` : 'Paid'}
                end={num(bill.total)}
              />
            ) : (
              <p>It is ready when the meters are read. Your rent is {kes(my.rent)}.</p>
            )}
            {wait.map((p) => (
              <p className="note" key={p.id}>
                {kes(p.amount)} waits for your landlord to confirm it.
              </p>
            ))}
            {no ? (
              <p className="note">
                <b>{kes(no.amount)} was not confirmed.</b> {no.why}
              </p>
            ) : null}
            <div className="btns">
              <Go href="/pay" kind="y" icon="money">
                {owed > 0 ? 'Pay' : 'Pay ahead'}
              </Go>
            </div>
          </section>
          {my.move && my.move.state !== 'done' ? (
            <div className="card">
              <Row
                href="/my-home"
                icon="out"
                title={`Moving out on ${day(my.move.leave_on)}`}
                sub={my.move.state === 'asked' ? 'Your home is checked next' : 'Checked. The deposit is next'}
              />
            </div>
          ) : null}
        </div>
        <div>
          {kinds.length ? (
            <section className="card">
              <h2>Your meters</h2>
              <div className="g2 flush">
                {kinds.map((k) => {
                  const r = my.readings.find((x) => x.kind === k),
                    used = k === 'water' ? bill?.water : bill?.power,
                    cost = k === 'water' ? bill?.water_cost : bill?.power_cost,
                    v = Number(r?.value ?? my.starts[k] ?? 0);
                  return (
                    <div key={k}>
                      <Meter kind={k} value={v} />
                      <p className="mcap">
                        {k === 'water' ? 'Water' : 'Electricity'}
                        <b className="num">{units(v)}</b>
                        {r && bill?.period === r.period && used != null ? (
                          <>
                            {units(used)} units, {kes(cost ?? 0)}
                          </>
                        ) : r ? (
                          `Read in ${monthName(r.period)}`
                        ) : (
                          'When you moved in'
                        )}
                        {r?.photo ? (
                          <>
                            <br />
                            <a href={`/photo/${r.id}`} target="_blank">
                              See the photo
                            </a>
                          </>
                        ) : null}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
          <section className="card">
            {open.slice(0, 3).map((i) => (
              <Row
                key={i.id}
                href="/issues"
                icon="warn"
                title={i.body}
                sub={i.state === 'sent' ? `${ISSUE[i.kind]}, sent` : `${ISSUE[i.kind]}, seen, being fixed`}
              />
            ))}
            {my.ended ? null : (
              <Row
                href="/issues?new=1"
                icon="plus"
                title="Something is broken"
                sub="Tell your caretaker and landlord"
              />
            )}
            <Row
              icon="key"
              title={my.landlord.name}
              sub={`${SIZE[my.size]}, rent ${num(my.rent)}`}
              end={<a href={`tel:${my.landlord.phone.replace(/[^\d+]/g, '')}`}>{my.landlord.phone}</a>}
            />
          </section>
          {places.length > 1 ? (
            <p>
              <Link href="/settings">See another home</Link>
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
