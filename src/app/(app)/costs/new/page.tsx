import type { Metadata } from 'next';
import { today } from '@/lib/format';
import { building, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { AddCost } from './add';
export const metadata: Metadata = { title: 'New cost' };
export default async function New({ searchParams }: PageProps<'/costs/new'>) {
  await manager();
  const { all, now } = await building((await searchParams).b as string);
  return (
    <>
      <Bar title="New cost" sub="Money you spent on a property" back="/add" />
      <div className="on-bg slim">
        <AddCost all={all.map((b) => ({ id: b.id, name: b.name }))} now={now.id} today={today()} />
      </div>
    </>
  );
}
