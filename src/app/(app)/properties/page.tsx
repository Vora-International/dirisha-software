import type { Metadata } from 'next';
import { buildings, homes, me } from '@/lib/session';
import { KIND } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Find } from '@/ui/find';
import { HomesList } from '@/ui/homes-list';
import { Row } from '@/ui/kit';
export const metadata: Metadata = { title: 'Homes' };
export default async function Homes({ searchParams }: PageProps<'/properties'>) {
  const m = await me(),
    f = (await searchParams).f === 'owe' ? 'owe' : 'all',
    [all, l] = await Promise.all([buildings(), homes()]);
  const places = (
    <section className="card">
      <h2>{all.length === 1 ? 'Property' : 'Properties'}</h2>
      {all.map((b) => (
        <Row
          key={b.id}
          href={`/properties/${b.id}`}
          icon="build"
          title={b.name}
          sub={[KIND[b.kind], b.place].filter(Boolean).join(', ')}
          end={((n) => `${n} ${n === 1 ? 'home' : 'homes'}`)(l.filter((h) => h.building === b.id).length)}
        />
      ))}
      {all.length ? null : (
        <p className="none">{m.runs ? 'There is no property yet.' : 'There is no property yet. The owner adds it.'}</p>
      )}
      {m.runs ? <Row href="/properties/new" icon="plus" title="Add a property" /> : null}
    </section>
  );
  return (
    <>
      <Bar title="Homes" back="/" />
      {m.runs ? (
        <>
          {l.length ? (
            <HomesList key={f} homes={l} places={all.map((b) => ({ id: b.id, name: b.name }))} first={f} />
          ) : null}
          {places}
        </>
      ) : (
        <Find homes={l} money={false} names={Object.fromEntries(all.map((b) => [b.id, b.name]))}>
          {places}
        </Find>
      )}
    </>
  );
}
