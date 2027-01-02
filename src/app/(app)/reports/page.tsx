import type { Metadata } from 'next';
import { cancelCost, removeChart, saveChart } from '@/actions/money';
import { check } from '@/lib/act';
import { books, latest } from '@/lib/books';
import { db } from '@/lib/db';
import { step, today } from '@/lib/format';
import { explore, view, type Spec } from '@/lib/report';
import { manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Go } from '@/ui/kit';
import { SavedChart } from '@/ui/saved-chart';
import { Reports } from './reports';
export const metadata: Metadata = { title: 'Reports' };
const ok = (m: unknown): m is string => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
/** Any question about the money, for any property, kind of home and time. The page filters without asking the server again */
export default async function Page({ searchParams }: PageProps<'/reports'>) {
  const m = await manager(),
    q = await searchParams,
    now = today().slice(0, 7);
  let from = ok(q.from) ? q.from : step(now, -11),
    to = ok(q.to) ? q.to : step(now, 1);
  if (from > to) [from, to] = [to, from];
  if (step(from, 35) < to) from = step(to, -35);
  const k = await books(from < step(now, -11) ? from : step(now, -11), to > step(now, 1) ? to : step(now, 1));
  if (!k.units.length)
    return (
      <>
        <Bar title="Reports" />
        <div className="card empty-state">
          <h2>Your reports start with your first property</h2>
          <p>Rent, water, electricity, costs and who pays on time show up here by themselves.</p>
          <Go href="/properties/new" kind="y">
            Add a property
          </Go>
        </div>
      </>
    );
  if (!k.bills.length && !k.costs.length)
    return (
      <>
        <Bar title="Reports" />
        <div className="card empty-state">
          <h2>Your reports start with your first bill</h2>
          <p>Rent, water, electricity, costs and who pays on time show up here by themselves.</p>
          <Go href={k.units.length ? '/properties' : '/properties/new'} kind="y">
            Go to my properties
          </Go>
        </div>
      </>
    );
  const saved = check(
      await (await db()).from('charts').select('id, name, spec').eq('account_id', m.account.id).order('created_at'),
    ) as { id: string; name: string; spec: Spec }[],
    last = latest(k),
    six = view(k, { b: '', kind: '', size: '', from: step(last, -5), to: last }),
    str = (x: unknown) => (typeof x === 'string' ? x.slice(0, 40) : '');
  return (
    <>
      <Bar title="Reports" />
      <Reports
        k={k}
        last={last}
        first={{
          r: str(q.r),
          b: str(q.b),
          kind: str(q.kind),
          size: str(q.size),
          from: ok(q.from) ? from : '',
          to: ok(q.to) ? to : '',
        }}
        saveChart={saveChart}
        cancelCost={cancelCost}
      />
      {saved.length ? (
        <section className="noprint">
          <div className="head">
            <h2>Your charts</h2>
          </div>
          <div className="tiles">
            {saved.map((c) => (
              <SavedChart key={c.id} card={{ ...explore(six, c.spec), title: c.name }} id={c.id} remove={removeChart} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
