import type { Metadata } from 'next';
import { anyone } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { News } from '@/ui/news';
export const metadata: Metadata = { title: 'Alerts' };
export default async function Page() {
  const p = await anyone();
  return (
    <>
      <Bar title="Alerts" sub={p.unseen ? `${p.unseen} new` : undefined} />
      <div className="slim">
        <News />
      </div>
    </>
  );
}
