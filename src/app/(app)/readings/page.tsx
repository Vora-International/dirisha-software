import type { Metadata } from 'next';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { month, monthName } from '@/lib/format';
import { building, me } from '@/lib/session';
import { Picker } from '@/ui/picker';
import { Readings, type Meter } from './readings';
export const metadata: Metadata = { title: 'Readings' };
export default async function Page({ searchParams }: PageProps<'/readings'>) {
  const q = await searchParams,
    m = month(q.m as string),
    user = await me(),
    { all, now } = await building(q.b as string),
    s = await db(),
    period = m + '-01';
  const units = check(
    await s
      .from('units')
      .select(
        'id, label, has_water, has_power, tenancies(name, start_date, end_date, water_start, power_start), readings(kind, period, value, photo, old_end, new_start), bills(id)',
      )
      .eq('building_id', now.id)
      .is('archived_at', null)
      .lte('readings.period', period)
      .eq('bills.period', period)
      .is('bills.void_at', null)
      .order('sort')
      .order('label'),
  ) as unknown as {
    id: string;
    label: string;
    has_water: boolean;
    has_power: boolean;
    tenancies: {
      name: string;
      start_date: string;
      end_date: string | null;
      water_start: number | null;
      power_start: number | null;
    }[];
    readings: {
      kind: string;
      period: string;
      value: number;
      photo: string | null;
      old_end: number | null;
      new_start: number | null;
    }[];
    bills: { id: string }[];
  }[];
  const meters: Meter[] = units.flatMap((u) =>
    (['water', 'power'] as const)
      .filter((k) => (k === 'water' ? u.has_water : u.has_power))
      .map((kind) => {
        const list = u.readings.filter((r) => r.kind === kind).sort((a, b) => b.period.localeCompare(a.period)),
          here = list.find((r) => r.period === period),
          before = list.find((r) => r.period < period),
          t = u.tenancies
            .filter((x) => !x.end_date || x.end_date > period)
            .sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
        const start = kind === 'water' ? t?.water_start : t?.power_start,
          fresh =
            t && start != null && !list.some((r) => r.period >= t.start_date.slice(0, 7) + '-01' && r.period < period);
        return {
          unit: u.id,
          label: u.label,
          who: t?.name ?? 'Empty',
          kind,
          last: fresh ? Number(start) : before ? Number(before.value) : null,
          value: here ? String(Number(here.value)) : '',
          photo: !!here?.photo,
          changed: here?.new_start != null,
          locked: u.bills.length > 0 && !!here,
        };
      }),
  );
  return (
    <>
      <Picker all={all} building={now.id} month={m} path="/readings" />
      {meters.length ? (
        <Readings key={now.id + m} meters={meters} building={now.id} period={m} name={monthName(m)} owner={user.id} />
      ) : (
        <section className="head">
          <h1>No meters here</h1>
          <p className="soft">Set a water or electricity price for the building, and tick the meters on each home.</p>
        </section>
      )}
    </>
  );
}
