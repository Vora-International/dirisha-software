import type { Metadata } from 'next';
import { addTenants } from '@/actions/tenants';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { num, today } from '@/lib/format';
import { building, buildings, homes, manager } from '@/lib/session';
import type { Size } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Fill } from '@/ui/fill';
import { Check, Field, Form, Go, Jump } from '@/ui/kit';
import { Plate } from '@/ui/plate';
export const metadata: Metadata = { title: 'Add tenants' };
type Cell = [name: string, label: string, type: 'text' | 'tel' | 'email' | 'decimal'];
const Cells = ({ u, l }: { u: { id: string; rent: number }; l: Cell[] }) =>
  l.map(([k, label, type]) => (
    <label key={k} className={'c-' + k}>
      <span>{label}</span>
      <input
        name={`${k}:${u.id}`}
        type={type === 'decimal' ? 'text' : type}
        inputMode={type === 'decimal' ? 'decimal' : undefined}
        autoComplete="off"
        defaultValue={k === 'rent' ? num(u.rent) : ''}
      />
    </label>
  ));
export default async function New({ searchParams }: PageProps<'/tenants/new'>) {
  await manager();
  const l = await homes(),
    asked = (await searchParams).b as string,
    free = (await buildings()).filter((b) => l.some((h) => h.building === b.id && h.state === 'empty')),
    { now } = await building(asked ?? free[0]?.id);
  const units = (
    check(
      await (
        await db()
      )
        .from('units')
        .select('id, label, size, rent, has_water, has_power, tenancies(id, end_date)')
        .eq('building_id', now.id)
        .is('archived_at', null)
        .order('sort')
        .order('label'),
    ) as {
      id: string;
      label: string;
      size: Size;
      rent: number;
      has_water: boolean;
      has_power: boolean;
      tenancies: { end_date: string | null }[];
    }[]
  ).filter((u) => !u.tenancies.some((t) => !t.end_date));
  const wifi = Number(now.wifi_price) > 0;
  return (
    <>
      <Bar title="Who lives here?" sub={now.name} back={`/properties/${now.id}`} />
      {free.length > 1 ? (
        <div className="filters">
          <Jump
            label="Property"
            value={`/tenants/new?b=${now.id}`}
            options={free.map((b) => ({ value: `/tenants/new?b=${b.id}`, label: b.name }))}
          />
        </div>
      ) : null}
      {units.length ? (
        <Form action={addTenants} label="Save tenants" className="bulk on-bg">
          <Fill homes={units.map((u) => ({ id: u.id, label: u.label }))} />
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
              <legend>
                <Plate label={u.label} size={u.size} />
              </legend>
              <input type="hidden" name="unit" value={u.id} />
              <input type="hidden" name={`label:${u.id}`} value={u.label} />
              <Cells
                u={u}
                l={[
                  ['name', 'Name', 'text'],
                  ['phone', 'Phone', 'tel'],
                  ['rent', 'Rent', 'decimal'],
                ]}
              />
              <details>
                <summary>Email, deposit and meters</summary>
                <div>
                  <Cells
                    u={u}
                    l={[
                      ['email', 'Email', 'email'],
                      ['deposit', 'Deposit', 'decimal'],
                      ['opening', 'Owes already', 'decimal'],
                      ...(u.has_water ? [['water_start', 'Water meter', 'decimal'] as Cell] : []),
                      ...(u.has_power ? [['power_start', 'Electricity meter', 'decimal'] as Cell] : []),
                    ]}
                  />
                  {wifi ? (
                    <label className="tick">
                      <span>Wi-Fi</span>
                      <input type="checkbox" name={`wifi:${u.id}`} />
                    </label>
                  ) : null}
                </div>
              </details>
            </fieldset>
          ))}
          <Check name="invite" label="Invite everyone with an email to their own login" />
        </Form>
      ) : (
        <div className="card empty-state">
          <h2>Every home here is taken</h2>
          <p>When somebody moves out, the home shows up here again.</p>
          <Go href={`/properties/${now.id}`} kind="quiet">
            Back to {now.name}
          </Go>
        </div>
      )}
    </>
  );
}
