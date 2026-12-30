import type { Metadata } from 'next';
import Link from '@/ui/link';
import { notFound } from 'next/navigation';
import { addHome, archiveBuilding, saveBuilding } from '@/app/actions';
import { buildings, manager } from '@/lib/session';
import { Pay, Prices } from '@/ui/building-fields';
import { Icon } from '@/ui/icon';
import { Area, Check, Field, Form, Go, Money, Sheet } from '@/ui/kit';
export const metadata: Metadata = { title: 'Building' };
export default async function Edit({ params }: PageProps<'/buildings/[id]'>) {
  await manager();
  const { id } = await params,
    b = (await buildings()).find((x) => x.id === id);
  if (!b) notFound();
  return (
    <div className="narrowin">
      <p className="back">
        <Link href="/settings">
          <Icon name="left" />
          Settings
        </Link>
      </p>
      <section className="head">
        <h1>{b.name}</h1>
      </section>
      <div className="row acts">
        <Sheet label="Add a home" title="Add a home" icon="plus">
          <Form action={addHome} label="Add home">
            <input type="hidden" name="building_id" value={b.id} />
            <Field label="Name" name="label" placeholder="D1" maxLength={20} required />
            <Money label="Usual rent a month" name="rent" required />
            <Check name="has_water" label="Has a water meter" defaultChecked={Number(b.water_price) > 0} />
            <Check name="has_power" label="Has an electricity meter" defaultChecked={Number(b.power_price) > 0} />
          </Form>
        </Sheet>
        <Go href={`/tenants/new?b=${b.id}`} kind="quiet" icon="plus">
          Add tenants
        </Go>
      </div>
      <Form action={saveBuilding} label="Save">
        <input type="hidden" name="id" value={b.id} />
        <Field label="Name" name="name" defaultValue={b.name} required />
        <Field label="Where is it?" name="place" defaultValue={b.place} />
        <Prices b={b} />
        <p className="soft">New prices count from the next bills. Bills already made stay as they are.</p>
        <Pay b={b} />
        <Area
          label="A line at the bottom of each bill"
          name="bill_note"
          defaultValue={b.bill_note}
          rows={2}
          maxLength={240}
          placeholder="Please pay by the 5th. Questions about a reading? Call us."
        />
      </Form>
      <div className="row">
        <Sheet label="Remove building" title={`Remove ${b.name}?`}>
          <Form action={archiveBuilding} label="Remove" kind="danger">
            <p className="soft">It leaves your list once no tenant lives in it. Old bills stay in your reports.</p>
            <input type="hidden" name="id" value={b.id} />
          </Form>
        </Sheet>
      </div>
    </div>
  );
}
