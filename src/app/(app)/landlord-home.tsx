import { monthName, today } from '@/lib/format';
import { greet } from '@/lib/greet';
import { arrived, buildings, homes, me } from '@/lib/session';
import { Front } from '@/ui/front';
import { Go } from '@/ui/kit';
import { Who } from '@/ui/who';

export async function LandlordHome() {
  const m = await me(),
    [all, l, g, lost] = await Promise.all([buildings(), homes(), greet(), arrived()]),
    who = <Who name={m.name} hi={g.hi} sub={g.sub} to="/settings" />;
  if (!all.length)
    return (
      <div className="scene">
        <section className="air">
          {who}
          <div className="count hey">
            <h1 className="num few">Welcome</h1>
            <p>Your homes will stand here.</p>
          </div>
        </section>
        <section className="owing">
          <h2>Add your first property</h2>
          <p>A house, bungalows or a block of flats. It takes a minute.</p>
          <Go href="/properties/new" kind="y">
            Add a property
          </Go>
        </section>
      </div>
    );
  return (
    <Front
      places={all.map((b) => ({ id: b.id, name: b.name, kind: b.kind, place: b.place }))}
      homes={l}
      bill={{ ids: g.toBill, month: monthName(today().slice(0, 7)).split(' ')[0] }}
      lost={lost.length}
      top={who}
    />
  );
}
