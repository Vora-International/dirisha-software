import type { Metadata } from 'next';
import { addBuilding } from '@/app/actions';
import { manager } from '@/lib/session';
import { Pay, Prices } from '@/ui/building-fields';
import { Field, Form, Money } from '@/ui/kit';
export const metadata: Metadata = { title: 'New building' };
export default async function New() {
  await manager();
  return (
    <div className="narrowin">
      <section className="head">
        <h1>Your building</h1>
        <p className="soft">You can change all of this later.</p>
      </section>
      <Form action={addBuilding} label="Add building">
        <Field label="Name" name="name" placeholder="Jacaranda Court" required />
        <Field label="Where is it?" name="place" placeholder="Magadi Road, Ongata Rongai" />
        <h2 className="gap">Homes</h2>
        <div className="pair">
          <Field label="Floors" name="floors" type="number" min={1} max={40} defaultValue={3} required />
          <Field label="Homes on each floor" name="each" type="number" min={1} max={60} defaultValue={5} required />
        </div>
        <p className="soft">They are named A1, A2, B1 and so on. You can rename, add and remove homes.</p>
        <Money label="Usual rent a month" name="rent" placeholder="18,500" required />
        <Prices />
        <Pay />
      </Form>
    </div>
  );
}
