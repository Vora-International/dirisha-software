import type { Metadata } from 'next';
import { addBuilding } from '@/actions/homes';
import { buildings, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Form } from '@/ui/kit';
import { Pay, Plan, Prices } from '@/ui/property-fields';
export const metadata: Metadata = { title: 'New property' };
export default async function New() {
  await manager();
  const [last] = (await buildings()).slice(-1);
  return (
    <>
      <Bar title="New property" back="/properties" />
      <div className="on-bg slim">
        <Form action={addBuilding} label="Add property" kind="y">
          <Plan />
          <Prices b={last} />
          <Pay b={last} />
        </Form>
      </div>
    </>
  );
}
