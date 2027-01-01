import type { Metadata } from 'next';
import Link from '@/ui/link';
import { kes, moment, monthName, num, paperNo, shortDay } from '@/lib/format';
import { HOW } from '@/lib/papers';
import { tenant } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Row } from '@/ui/kit';
export const metadata: Metadata = { title: 'Bills' };
const T = { bills: 'Bills', receipts: 'Receipts', reminders: 'Reminders' } as const;
export default async function Page({ searchParams }: PageProps<'/bills'>) {
  const { my } = await tenant(),
    raw = (await searchParams).k,
    k = (typeof raw === 'string' && Object.hasOwn(T, raw) ? raw : 'bills') as keyof typeof T;
  return (
    <>
      <Bar title="Bills" sub={my.owed > 0 ? `${kes(my.owed)} to pay` : 'Nothing to pay'} />
      <nav className="seg on-bg" aria-label="Show">
        {Object.entries(T).map(([id, n]) => (
          <Link key={id} href={`/bills?k=${id}`} aria-current={k === id ? 'page' : undefined}>
            {n}
          </Link>
        ))}
      </nav>
      <div className="card">
        {k === 'bills'
          ? my.bills.map((b) => (
              <Row
                key={b.id}
                href={`/p/${b.token}`}
                icon="file"
                title={monthName(b.period)}
                sub={`${paperNo('bill', b.number)}, ${b.left > 0 ? (b.left < b.total ? `${num(b.left)} left` : 'not yet') : 'paid'}`}
                end={num(b.total)}
              />
            ))
          : null}
        {k === 'receipts' ? (
          <>
            {my.proofs.map((p) => (
              <Row
                key={p.id}
                icon={p.state === 'wait' ? 'money' : 'warn'}
                title={kes(p.amount)}
                sub={p.state === 'wait' ? 'Waits for your landlord' : p.why}
                end={
                  <span className={'tag ' + (p.state === 'no' ? 'late' : '')}>
                    {p.state === 'wait' ? 'Sent' : 'Not confirmed'}
                  </span>
                }
              />
            ))}
            {my.payments.map((p) => (
              <Row
                key={p.id}
                href={`/p/${p.token}`}
                icon="tick"
                title={kes(p.amount)}
                sub={`${paperNo('receipt', p.number)}, ${shortDay(p.on)}`}
                end={HOW[p.how as keyof typeof HOW]}
              />
            ))}
          </>
        ) : null}
        {k === 'reminders'
          ? my.reminders.map((r, i) => <Row key={i} icon="bell" title={r.title} sub={moment(r.at)} />)
          : null}
        {(k === 'bills' && !my.bills.length) ||
        (k === 'receipts' && !my.payments.length && !my.proofs.length) ||
        (k === 'reminders' && !my.reminders.length) ? (
          <p className="none">
            {k === 'bills'
              ? 'Your first bill shows up here.'
              : k === 'receipts'
                ? 'Every payment gives a receipt, and it stays here.'
                : 'No reminders.'}
          </p>
        ) : null}
      </div>
    </>
  );
}
