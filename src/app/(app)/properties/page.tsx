import type { Metadata } from 'next';
import { buildings, homes, me } from '@/lib/session';
import { KIND } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Go, Row } from '@/ui/kit';
import { Find } from '@/ui/find';
import { PropertyCard } from '../landlord-home';
export const metadata: Metadata = { title: 'Properties' };
export default async function Properties() {
  const m = await me(),
    [all, l] = await Promise.all([buildings(), homes()]);
  return (
    <>
      <Bar
        title={m.runs ? 'Properties' : 'Homes'}
        sub={`${all.length} ${all.length === 1 ? 'place' : 'places'}, ${l.length} ${l.length === 1 ? 'home' : 'homes'}`}
      />
      <Find homes={l} money={m.runs} names={Object.fromEntries(all.map((b) => [b.id, b.name]))}>
        {m.runs ? (
          <>
            <div className="tiles">
              {all.map((b) => (
                <PropertyCard key={b.id} b={b} l={l.filter((h) => h.building === b.id)} />
              ))}
            </div>
            <div className="slim">
              <Go href="/properties/new" kind="quiet" icon="plus">
                Add a property
              </Go>
            </div>
          </>
        ) : (
          <div className="card">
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
            {all.length ? null : <p className="none">There is no property yet. The owner adds it.</p>}
          </div>
        )}
      </Find>
    </>
  );
}
