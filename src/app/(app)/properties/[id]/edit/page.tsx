import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { addHome, archiveBuilding, saveBuilding } from '@/actions/homes';
import { buildings, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Area, Check, Choice, Field, Form, Money, Sheet } from '@/ui/kit';
import { KindPick, Pay, Prices, Reminders, Sizes } from '@/ui/property-fields';
export const metadata: Metadata = { title: 'Edit property' };
export default async function Edit({ params }: PageProps<'/properties/[id]/edit'>) {
  await manager();
  const { id } = await params,
    b = (await buildings()).find((x) => x.id === id);
  if (!b) notFound();
  return (
    <>
      <Bar title={b.name} sub="Prices, payment and reminders" back={`/properties/${id}`} />
      <div className="on-bg slim">
        <Form action={saveBuilding} label="Save">
          <input type="hidden" name="id" value={b.id} />
          <KindPick value={b.kind} />
          <Field label="Name" name="name" defaultValue={b.name} required />
          <Field label="Where is it?" name="place" defaultValue={b.place} />
          <Prices b={b} />
          <p>New prices count from the next bills. Bills already made stay as they are.</p>
          <Pay b={b} />
          <Reminders b={b} />
          <Area
            label="A line at the bottom of each bill"
            name="bill_note"
            defaultValue={b.bill_note}
            rows={2}
            maxLength={240}
            placeholder="Questions about a reading? Call us."
          />
        </Form>
        <div className="btns">
          <Sheet label="Add a home" title="Add a home" icon="plus">
            <Form action={addHome} label="Add home">
              <input type="hidden" name="building_id" value={b.id} />
              <div className="pair">
                <Field label="Name" name="label" placeholder="D1" maxLength={20} required />
                <Choice label="Kind of home" name="size" defaultValue="1br">
                  <Sizes />
                </Choice>
              </div>
              <div className="pair">
                <Money label="Usual rent a month" name="rent" required />
                <Field
                  label="Floor, 0 is the ground"
                  name="floor"
                  type="number"
                  min={0}
                  max={60}
                  defaultValue={0}
                  required
                />
              </div>
              <Check name="has_water" label="Has a water meter" defaultChecked={Number(b.water_price) > 0} />
              <Check name="has_power" label="Has an electricity meter" defaultChecked={Number(b.power_price) > 0} />
            </Form>
          </Sheet>
          <Sheet label="Remove property" title={`Remove ${b.name}?`}>
            <Form action={archiveBuilding} label="Remove" kind="danger">
              <p>It leaves your list once no tenant lives in it. Old bills stay in your reports.</p>
              <input type="hidden" name="id" value={b.id} />
            </Form>
          </Sheet>
        </div>
      </div>
    </>
  );
}
