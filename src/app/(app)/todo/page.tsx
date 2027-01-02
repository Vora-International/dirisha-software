import type { Metadata } from 'next';
import { arrived, buildings, homes, manager, todo } from '@/lib/session';
import { Arrival } from '@/ui/arrival';
import { Bar } from '@/ui/bar';
import { Issue } from '@/ui/issue';
import { Move } from '@/ui/move';
import { News } from '@/ui/news';
import { Proof } from '@/ui/proof';
export const metadata: Metadata = { title: 'Alerts' };
export default async function Page() {
  await manager();
  const t = await todo(),
    money = await arrived(),
    live = money.length ? await homes() : [],
    places = money.length ? Object.fromEntries((await buildings()).map((b) => [b.id, b.name])) : {},
    open = t.issues.filter((i) => i.state !== 'done'),
    n = money.length + t.proofs.length + t.moves.length + open.length;
  return (
    <>
      <Bar title="Alerts" sub={n ? `${n} ${n === 1 ? 'thing needs' : 'things need'} you` : 'Nothing waits for you'} />
      {n ? (
        <div className="cols">
          <div>
            {money.map((a) => (
              <Arrival key={a.id} a={a} homes={live} places={places} />
            ))}
            {t.proofs.map((p) => (
              <Proof key={p.id} p={p} />
            ))}
            {t.moves.map((m) => (
              <Move key={m.id} m={m} money />
            ))}
            {open.map((i) => (
              <Issue key={i.id} i={i} />
            ))}
          </div>
          <div>
            <News quiet />
          </div>
        </div>
      ) : (
        <div className="slim">
          <News />
        </div>
      )}
    </>
  );
}
