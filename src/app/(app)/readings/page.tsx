import type { Metadata } from 'next';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { month, monthName } from '@/lib/format';
import { building, me } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Picker } from '@/ui/picker';
import { Readings, type Meter } from './readings';
export const metadata: Metadata = { title: 'Read the meters' };
export default async function Page({ searchParams }: PageProps<'/readings'>) {
  const q = await searchParams,
    m = month(q.m as string),
    user = await me(),
    { all, now } = await building(q.b as string);
  const meters = check(await (await db()).rpc('meters', { p_building: now.id, p_period: m + '-01' })) as (Omit<
    Meter,
    'value'
  > & {
    value: number | null;
  })[];
  return (
    <>
      <Bar title="Read the meters" sub={now.name} />
      <Picker all={all} building={now.id} month={m} path="/readings" />
      {meters.length ? (
        <Readings
          key={now.id + m}
          meters={meters.map((x) => ({
            ...x,
            last: x.last == null ? null : Number(x.last),
            value: x.value == null ? '' : String(Number(x.value)),
          }))}
          building={now.id}
          period={m}
          name={monthName(m)}
          owner={user.id}
        />
      ) : (
        <div className="card empty-state">
          <h2>No meters here</h2>
          <p>
            {user.runs
              ? 'Add a water or electricity price to the property. Then the meters show up here.'
              : 'Nothing to read at this property.'}
          </p>
        </div>
      )}
    </>
  );
}
