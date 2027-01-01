import type { Metadata } from 'next';
import { monthName, today } from '@/lib/format';
import { db } from '@/lib/db';
import { tenant } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { PayForm } from './pay';
export const metadata: Metadata = { title: 'Pay' };
export default async function Page() {
  const { my } = await tenant(),
    b = my.building,
    auto = (await (await db()).rpc('auto_pay', { p_tenancy: my.id })).data === true;
  return (
    <>
      <Bar title="Pay" sub={`Home ${my.label}, ${b.name}`} />
      <div className="cols">
        <section className="card">
          <h2>1. Send the money</h2>
          {b.pay_number ? (
            <>
              <p>Pay only to this number:</p>
              <p className="big num gap">
                {b.pay_number}
                <small>
                  {b.pay_kind === 'paybill'
                    ? `Paybill. Account ${my.label}`
                    : b.pay_kind === 'till'
                      ? 'Buy Goods till'
                      : 'Send money, M-Pesa'}
                </small>
              </p>
            </>
          ) : null}
          {auto ? (
            <p className="note ok">
              This number tells us by itself. Your receipt is here a minute after you pay, so you send nothing.
            </p>
          ) : null}
          {b.pay_bank ? <p className="note bank">{b.pay_bank}</p> : null}
          {b.pay_number || b.pay_bank ? null : (
            <p>
              Ask {my.landlord.name} how to pay: <span className="line">{my.landlord.phone}</span>
            </p>
          )}
          <p className="gap">Your money goes straight to {my.landlord.name}. Dirisha never holds it.</p>
        </section>
        <section className="card">
          <h2>{auto ? 'Not here after a few minutes?' : '2. Send the proof'}</h2>
          <PayForm
            owed={Math.max(0, my.owed)}
            rent={my.rent}
            today={today()}
            own={b.pay_number}
            name={my.name.split(' ')[0]}
            landlord={my.landlord.name}
            month={my.bills[0] ? monthName(my.bills[0].period).split(' ')[0] : ''}
          />
        </section>
      </div>
    </>
  );
}
