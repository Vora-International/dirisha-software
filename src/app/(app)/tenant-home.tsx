import Link from '@/ui/link';
import { day, daysSince, hello, kes, monthName, num, today, units } from '@/lib/format';
import { tenant } from '@/lib/session';
import { ISSUE, SIZE } from '@/lib/types';
import { Acts } from '@/ui/acts';
import { Due, type Tone } from '@/ui/due';
import { Row } from '@/ui/kit';
import { Meter } from '@/ui/meter';
import { Who } from '@/ui/who';

/** After this many days a reminder is not enough. The tenant finds a red letter on the first page */
const LETTER = 21;

export async function TenantHome() {
  const { my, places } = await tenant(),
    bill = my.bills[0],
    owed = Number(my.owed),
    wait = my.proofs.filter((p) => p.state === 'wait'),
    no = my.proofs.find((p) => p.state === 'no' && !my.payments.some((x) => x.at > p.at)),
    open = my.issues.filter((i) => i.state !== 'done'),
    kinds = (['water', 'power'] as const).filter((k) => (k === 'water' ? my.has_water : my.has_power));
  const first = my.name.split(' ')[0],
    gone = !!my.ended && my.ended <= today(),
    month = bill ? monthName(bill.period).split(' ')[0] : '',
    open_ = my.bills.filter((b) => Number(b.left) > 0),
    oldest = open_.at(-1),
    came = open_.reduce((a, b) => a + Number(b.total) - Number(b.left), 0),
    asked = open_.reduce((a, b) => a + Number(b.total), 0),
    late = my.late > 0,
    days = late && oldest ? Math.max(1, daysSince(oldest.due)) : 0,
    checking = wait.reduce((a, p) => a + Number(p.amount), 0),
    letter = !gone && days > LETTER && checking < my.late,
    call = `tel:${my.landlord.phone.replace(/[^\d+]/g, '')}`,
    fresh = owed <= 0 && my.payments[0]?.at.slice(0, 10) === today();
  const tone: Tone = letter ? 'red' : owed > 0 ? (came > 0 ? 'part' : late ? 'red' : 'soon') : bill ? 'ok' : 'soon';
  const [hi, now] = gone
    ? [`${hello()}, ${first}`, 'You have moved out']
    : fresh
      ? [`Asante, ${first}`, month ? `${month} is paid` : 'Your payment is in']
      : [
          `${hello()}, ${first}`,
          checking
            ? 'Your payment is being checked'
            : owed <= 0
              ? bill
                ? 'You are all paid up'
                : 'Your first bill is on its way'
              : came > 0
                ? came * 2 >= asked
                  ? 'More than half is done'
                  : 'You have made a start'
                : late
                  ? `${month} rent is waiting for you`
                  : bill
                    ? `Rent is due on ${day(bill.due).replace(/ \d{4}$/, '')}`
                    : 'There is something to pay',
        ];
  return (
    <>
      <Who first name={my.name} hi={hi} sub={now} to="/my-home" />
      <div className="bar desk">
        <div>
          <h1>{hi}</h1>
          <p>{now}</p>
        </div>
      </div>
      <div className="cols">
        <div>
          {gone ? (
            <div className="card">
              <h2>You have moved out</h2>
              <p>Thank you for living here. Your bills and receipts stay in Bills.</p>
              {owed > 0 ? <p className="bad">{kes(owed)} is still to pay.</p> : null}
            </div>
          ) : null}
          <Due
            tone={tone}
            top={owed < 0 ? 'Paid ahead' : bill ? (came > 0 && owed > 0 ? 'Left to pay' : `${month} rent`) : 'Rent'}
            amount={owed ? num(Math.abs(owed)) : bill ? undefined : num(my.rent)}
            words="All paid"
            warn={
              letter ? (
                <>
                  <h2>Your tenancy may be cancelled</h2>
                  <p>Pay today, or call {my.landlord.name} and agree on a day. If not, a written notice may follow.</p>
                  <div className="btns">
                    <Link className="btn" href="/pay">
                      Pay now
                    </Link>
                    <a className="btn thin" href={call}>
                      Call
                    </a>
                  </div>
                </>
              ) : undefined
            }
            pill={
              owed < 0
                ? 'Nothing to pay'
                : owed === 0
                  ? bill
                    ? my.payments[0]
                      ? `Paid ${day(my.payments[0].on).replace(/ \d{4}$/, '')}`
                      : 'Paid'
                    : 'No bill yet'
                  : tone === 'part'
                    ? `${num(came)} paid`
                    : late
                      ? `${days} ${days === 1 ? 'day' : 'days'} late`
                      : bill
                        ? `Due ${day(bill.due).replace(/ \d{4}$/, '')}`
                        : 'Open'
            }
          >
            {letter ? null : (
              <Link className="btn" href="/pay">
                {owed > 0 ? 'Pay' : 'Pay ahead'}
              </Link>
            )}
          </Due>
          {wait.map((p) => (
            <p className="note on" key={p.id}>
              {kes(p.amount)} waits for your landlord to confirm it.
            </p>
          ))}
          {no ? (
            <p className="note on">
              <b>{kes(no.amount)} was not confirmed.</b> {no.why}
            </p>
          ) : null}
          <Acts
            list={[
              owed > 0 && bill
                ? { name: 'Invoice', icon: 'file', href: `/p/${bill.token}` }
                : my.payments[0]
                  ? { name: 'Receipt', icon: 'file', href: `/p/${my.payments[0].token}` }
                  : null,
              kinds.length ? { name: 'Usage', icon: 'trend', href: '/usage' } : null,
              gone ? null : { name: 'Repairs', icon: 'tool', href: '/issues' },
              { name: 'Call', icon: 'phone', href: call },
            ]}
          />
          {my.bills.length ? (
            <>
              <div className="head">
                <h2>Latest</h2>
                <Link href="/bills">See all</Link>
              </div>
              <div className="stack">
                {my.bills.slice(0, 4).map((b) => {
                  const left = Number(b.left),
                    over = left > 0 && daysSince(b.due) > 0;
                  return (
                    <Row
                      key={b.id}
                      href={`/p/${b.token}`}
                      icon={left > 0 ? 'clock' : 'tick'}
                      tone={left <= 0 ? 'ok' : left < Number(b.total) ? 'part' : over ? 'late' : undefined}
                      title={monthName(b.period).split(' ')[0]}
                      sub={left > 0 ? `Due ${day(b.due).replace(/ \d{4}$/, '')}` : `Bill for ${monthName(b.period)}`}
                      end={
                        <>
                          {num(b.total)}
                          <small className={left <= 0 ? 'good' : left < Number(b.total) ? 'half' : over ? 'bad' : ''}>
                            {left <= 0
                              ? 'Paid'
                              : left < Number(b.total)
                                ? `${num(left)} left`
                                : over
                                  ? 'Late'
                                  : 'Not yet'}
                          </small>
                        </>
                      }
                    />
                  );
                })}
              </div>
            </>
          ) : null}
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
                icon="tool"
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
              href="/my-home"
              icon="key"
              title={`Home ${my.label}, ${my.building.name}`}
              sub={`${SIZE[my.size]}, rent ${num(my.rent)}. ${my.landlord.name}`}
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
