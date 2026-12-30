import type { Metadata } from 'next';
import Link from '@/ui/link';
import { redirect } from 'next/navigation';
import { addTenants } from '@/app/actions';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { today } from '@/lib/format';
import { building, manager } from '@/lib/session';
import { Field, Form } from '@/ui/kit';
export const metadata: Metadata = { title: 'Add tenants' };
export default async function New({ searchParams }: PageProps<'/tenants/new'>) {
  await manager();
  const { now } = await building((await searchParams).b as string),
    units = (
      check(
        await (
          await db()
        )
          .from('units')
          .select('id, label, rent, has_water, has_power, tenancies(id, end_date)')
          .eq('building_id', now.id)
          .is('archived_at', null)
          .order('sort')
          .order('label'),
      ) as {
        id: string;
        label: string;
        rent: number;
        has_water: boolean;
        has_power: boolean;
        tenancies: { end_date: string | null }[];
      }[]
    ).filter((u) => !u.tenancies.some((t) => !t.end_date));
  if (!units.length) redirect('/');
  return (
    <>
      <section className="head">
        <h1>Who lives here?</h1>
        <p className="soft">
          Leave empty homes blank. An email lets you send bills with one tap. The meter numbers are where counting
          begins.
        </p>
      </section>
      <Form action={addTenants} label="Save tenants" className="bulk">
        <Field
          label="Count from"
          name="start_date"
          type="date"
          defaultValue={today().slice(0, 7) + '-01'}
          required
          hint="Usually the first day of this month"
        />
        {units.map((u) => (
          <fieldset key={u.id}>
            <legend>{u.label}</legend>
            <input type="hidden" name="unit" value={u.id} />
            <input type="hidden" name={`label:${u.id}`} value={u.label} />
            {(
              [
                ['name', 'Name', 'text', true],
                ['phone', 'Phone', 'tel', true],
                ['email', 'Email', 'email', true],
                ['rent', 'Rent', 'decimal', true],
                ['water_start', 'Water meter', 'decimal', u.has_water],
                ['power_start', 'Electricity meter', 'decimal', u.has_power],
                ['opening', 'Owes already', 'decimal', true],
              ] as const
            )
              .filter((x) => x[3])
              .map(([k, label, type]) => (
                <label key={k} className={'c-' + k}>
                  <span>{label}</span>
                  <input
                    name={`${k}:${u.id}`}
                    type={type === 'decimal' ? 'text' : type}
                    inputMode={type === 'decimal' ? 'decimal' : undefined}
                    autoComplete="off"
                    defaultValue={k === 'rent' ? u.rent : ''}
                  />
                </label>
              ))}
          </fieldset>
        ))}
      </Form>
      <p className="also">
        <Link href="/">Later</Link>
      </p>
    </>
  );
}
