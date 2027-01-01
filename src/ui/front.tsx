'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from '@/ui/link';
import { num } from '@/lib/format';
import { STATE, type HomeNow, type Kind } from '@/lib/types';
import { homeRow } from './home-row';
import { Icon } from './icon';
import { search } from './find';
import { Remind } from './remind';
import { WIDE } from './street';

export type Place = { id: string; name: string; kind: Kind };

/** One property as it looks from the street. Light in the window means the rent is in */
export function Facade({ kind, homes }: { kind: Kind; homes: HomeNow[] }) {
  const box = useRef<HTMLDivElement>(null),
    tall = kind === 'apartments' || kind === 'flats',
    floors = [...new Set(homes.map((h) => h.floor))].sort((a, b) => b - a),
    wide = Math.max(1, ...floors.map((f) => homes.filter((h) => h.floor === f).reduce((a, h) => a + WIDE[h.size], 0)));
  // As large as the sky allows, in the middle, with every window at the same scale
  useEffect(() => {
    const e = box.current;
    if (!e || !tall) return;
    const fit = () => {
      const room = e.parentElement!.getBoundingClientRect(),
        high = 0.27 + 0.79 * (floors.length - 1) + 0.96; // parapet, floors, ground floor, in widths of a window
      e.style.width = `${Math.floor(Math.min(room.width, (room.height / high) * wide, wide * 170))}px`;
    };
    fit();
    const see = new ResizeObserver(fit);
    see.observe(e.parentElement!);
    return () => see.disconnect();
  }, [tall, floors.length, wide]);
  const say = (h: HomeNow) => `${h.label}, ${h.tenant ? `${h.tenant}, ${STATE[h.state]}` : 'To let'}`,
    bays = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => <i key={i} className={'bay c' + ((from + i) % 5)} />);
  if (!tall)
    return (
      <div className={'homes n' + Math.min(6, homes.length)}>
        {homes.slice(0, 12).map((h) => (
          <Link key={h.id} href={`/home/${h.id}`} aria-label={say(h)} className={`u house ${h.state}`}>
            <i className={'hs ' + (kind === 'mansions' ? 'mans' : 'bung')} />
          </Link>
        ))}
      </div>
    );
  return (
    <div className="block" ref={box}>
      <i className="tank" />
      <div className="floor par">{bays(0, wide)}</div>
      {floors.map((f, i) => {
        let at = 0;
        const l = homes.filter((h) => h.floor === f),
          used = l.reduce((a, h) => a + WIDE[h.size], 0);
        return (
          <div key={f} className={`floor ${i === floors.length - 1 ? 'gf' : i === 0 ? 'top' : 'midf'}`}>
            {l.map((h) => {
              const from = at;
              at += WIDE[h.size];
              return (
                <Link key={h.id} href={`/home/${h.id}`} aria-label={say(h)} className={`u w${WIDE[h.size]} ${h.state}`}>
                  {bays(from, WIDE[h.size])}
                  {h.tenant ? null : <b className="let">To let</b>}
                </Link>
              );
            })}
            {Array.from({ length: wide - used }, (_, k) => (
              <span key={k} className="u w1 bare" aria-hidden="true">
                {bays(used + k, 1)}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** The first thing a landlord sees: how many have paid, the building, a search, and who is still to pay */
export function Front({
  places,
  homes,
  bill,
  children,
}: {
  places: Place[];
  homes: HomeNow[];
  /** Homes without a bill for this month, and the name of the month */
  bill: { ids: string[]; month: string };
  children: ReactNode;
}) {
  const [id, setId] = useState(places[0].id),
    [q, setQ] = useState(''),
    place = places.find((p) => p.id === id) ?? places[0],
    names = Object.fromEntries(places.map((p) => [p.id, p.name])),
    here = homes.filter((h) => h.building === place.id),
    lived = here.filter((h) => h.tenant),
    open = lived.filter((h) => (h.owed ?? 0) > 0),
    due = open.reduce((a, h) => a + (h.owed ?? 0), 0),
    billed = lived.filter((h) => h.state !== 'new' || (h.owed ?? 0) > 0),
    paid = billed.length - open.length,
    waits = here.filter((h) => bill.ids.includes(h.id)).length,
    owing = [...open].sort((a, b) => (b.late ?? 0) - (a.late ?? 0) || (b.owed ?? 0) - (a.owed ?? 0)),
    found = search(homes, names, q);
  const list = (
    <>
      <div className="hh">
        <h2>
          {owing.length
            ? 'Still to pay'
            : !lived.length
              ? 'Who lives here?'
              : waits
                ? `${waits} ${waits === 1 ? 'home' : 'homes'} to bill`
                : 'Everyone has paid'}
        </h2>
        {owing.length ? <Link href="/reports?r=owe">See all</Link> : null}
      </div>
      {owing.slice(0, 4).map((h) => homeRow(h, true, h.tenant ? `Home ${h.label}` : undefined))}
      {owing.length ? (
        <div className="btns">
          <Remind
            key={place.id}
            ids={owing.map((h) => h.tenancy!).filter(Boolean)}
            label={owing.length === 1 ? 'Remind' : `Remind all ${owing.length}`}
          />
        </div>
      ) : (
        <>
          <p>
            {!lived.length
              ? 'Add your tenants. Then their bills start here.'
              : waits
                ? `Read the meters, then make the ${bill.month} bills.`
                : 'Nobody to chase this month.'}
          </p>
          {!lived.length || waits ? (
            <div className="btns">
              <Link className="btn y" href={lived.length ? `/properties/${place.id}` : `/tenants/new?b=${place.id}`}>
                {lived.length ? 'Go to the bills' : 'Add tenants'}
              </Link>
            </div>
          ) : null}
        </>
      )}
    </>
  );
  return (
    <div className="street">
      <section className="sky">
        {places.length > 1 ? (
          <div className="chips" role="group" aria-label="Property">
            {places.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === place.id} onClick={() => setId(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="where">{place.name}</p>
        )}
        <div className="count">
          <p className="num">
            {billed.length ? (
              <>
                {paid} <span>of {billed.length}</span>
              </>
            ) : (
              <>
                {here.length} <span>{here.length === 1 ? 'home' : 'homes'}</span>
              </>
            )}
          </p>
          <p>
            {due
              ? `have paid. KSh ${num(Math.round(due))} to come`
              : billed.length
                ? 'have paid'
                : lived.length
                  ? `${lived.length} lived in. No bills yet`
                  : 'No tenants yet'}
          </p>
        </div>
        <div className="view">
          <Facade key={place.id} kind={place.kind} homes={here} />
        </div>
        <aside className="card owing desk">{list}</aside>
      </section>
      {homes.some((h) => h.tenant) ? (
        <label className="seek">
          <Icon name="find" />
          <input
            type="search"
            aria-label="Find a tenant or a home"
            placeholder={homes.length > 1 ? 'Find a tenant or a home' : 'Find a tenant'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      ) : null}
      {q.trim() ? (
        <div className="card" role="status">
          {found.slice(0, 40).map((h) => homeRow(h, true, `Home ${h.label}, ${names[h.building]}`))}
          {found.length ? null : <p className="none">Nobody by that name. Try the number of the home.</p>}
        </div>
      ) : (
        <>
          <section className="card owing thin">{list}</section>
          {children}
        </>
      )}
    </div>
  );
}
