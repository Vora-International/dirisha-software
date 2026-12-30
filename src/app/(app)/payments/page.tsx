import type { Metadata } from 'next';
import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { kes, month, monthName, num, paperNo, shortDay, step, today } from '@/lib/format';
import { HOW } from '@/lib/papers';
import { manager } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Sheet } from '@/ui/kit';
import { AddPayment, type Who } from './add';
export const metadata: Metadata = { title: 'Payments' };
export default async function Payments({ searchParams }: PageProps<'/payments'>) {
  const q = await searchParams,
    m = month(q.m as string),
    user = await manager(),
    s = await db();
  const [who, list] = await Promise.all([
    s.rpc('balances', { p_account: user.account.id }).then((r) => check(r) as (Who & { ended: string | null })[]),
    s
      .from('payments')
      .select('id, number, amount, paid_on, method, reference, void_at, sent_at, tenancies(name, units(label))')
      .eq('account_id', user.account.id)
      .gte('paid_on', m + '-01')
      .lt('paid_on', step(m, 1) + '-01')
      .order('paid_on', { ascending: false })
      .order('number', { ascending: false })
      .then(
        (r) =>
          check(r) as unknown as {
            id: string;
            number: number;
            amount: number;
            paid_on: string;
            method: keyof typeof HOW;
            reference: string;
            void_at: string | null;
            tenancies: { name: string; units: { label: string } };
          }[],
      ),
  ]);
  const open = who.filter((w) => !w.ended || w.ended >= today() || Number(w.balance) > 0),
    sum = list.filter((p) => !p.void_at).reduce((a, p) => a + Number(p.amount), 0);
  return (
    <>
      <div className="picker">
        <strong>Payments</strong>
        <nav aria-label="Month">
          <Link href={`/payments?m=${step(m, -1)}`} aria-label={monthName(step(m, -1))}>
            <Icon name="left" />
          </Link>
          <span>{monthName(m)}</span>
          <Link href={`/payments?m=${step(m, 1)}`} aria-label={monthName(step(m, 1))}>
            <Icon name="right" />
          </Link>
        </nav>
      </div>
      <section className="head">
        <h1 className="num">
          {kes(sum)} <em>received</em>
        </h1>
      </section>
      <div className="row acts">
        {open.length ? (
          <Sheet
            key={String(q.t ?? '') + String(q.add ?? '')}
            label="Add payment"
            title="Add a payment"
            kind=""
            icon="plus"
            open={q.add === '1'}
          >
            <AddPayment
              who={open}
              chosen={typeof q.t === 'string' ? q.t : ''}
              today={today()}
              many={new Set(open.map((w) => w.building)).size > 1}
            />
          </Sheet>
        ) : (
          <p className="soft">Add a tenant first. Then payments can be recorded here.</p>
        )}
      </div>
      <ul className="list">
        {list.map((p) => (
          <li key={p.id} className={p.void_at ? 'gone' : ''}>
            <Link href={`/receipts/${p.id}`}>
              <span>
                <strong>{p.tenancies.name}</strong>
                <small>
                  Home {p.tenancies.units.label}, {HOW[p.method]}
                  {p.reference ? ` ${p.reference}` : ''}, {shortDay(p.paid_on)}
                  {p.void_at ? ', cancelled' : ''}
                </small>
              </span>
              <b className="num in">
                +{num(p.amount)}
                <small>{paperNo('receipt', p.number)}</small>
              </b>
              <Icon name="right" />
            </Link>
          </li>
        ))}
        {!list.length ? <li className="none">Payments in {monthName(m)} show here.</li> : null}
      </ul>
    </>
  );
}
