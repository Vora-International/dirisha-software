import type { Metadata } from 'next';
import { addBuilding } from '@/actions/homes';
import { buildings, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { NewProperty } from '@/ui/property-fields';
export const metadata: Metadata = { title: 'New property' };
export default async function New() {
  await manager();
  const [last] = (await buildings()).slice(-1);
  return (
    <>
      <Bar title="New property" back="/properties" />
      <div className="on-bg slim">
        <NewProperty action={addBuilding} last={last} />
      </div>
    </>
  );
}
