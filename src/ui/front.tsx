'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from '@/ui/link';
import { num } from '@/lib/format';
import { STATE, type HomeNow, type Kind } from '@/lib/types';
import { search } from './find';
import { Icon } from './icon';
import { owes } from './owes';
import { Remind } from './remind';
import { bay, HomeSheet, SIGNS, WIDE } from './street';

export type Place = { id: string; name: string; kind: Kind; place: string };
const ALL = 'all';
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const isTall = (k: Kind) => k === 'apartments' || k === 'flats';
/** How wide and high a property is, in windows */
function size(kind: Kind, homes: HomeNow[], one: boolean) {
  if (!isTall(kind)) return one ? null : { wide: 2.6, high: 1.7 };
  const floors = [...new Set(homes.map((h) => h.floor))].sort((a, b) => b - a);
  return {
    floors,
    wide: Math.max(1, ...floors.map((f) => homes.filter((h) => h.floor === f).reduce((a, h) => a + WIDE[h.size], 0))),
    high: 0.27 + 0.79 * (floors.length - 1) + 0.96 + 0.5, // parapet, floors, ground floor, tank
  };
}

/** A property as it looks from the street. Light in the window means the rent is in */
function Facade({
  kind,
  homes,
  one,
  knock,
}: {
  kind: Kind;
  homes: HomeNow[];
  one: boolean;
  knock?: (h: HomeNow) => void;
}) {
  const say = (h: HomeNow) => `${h.label}, ${h.tenant ? `${h.tenant}, ${STATE[h.state]}` : 'To let'}`,
    signs = homes.filter((h) => !h.tenant).length <= SIGNS,
    bays = (from: number, n: number) => Array.from({ length: n }, (_, i) => bay(from + i));
  const home = (h: HomeNow, c: string, inside: ReactNode) =>
    knock ? (
      <button key={h.id} type="button" className={`u ${c} ${h.state}`} aria-label={say(h)} onClick={() => knock(h)}>
        {inside}
      </button>
    ) : (
      <span key={h.id} className={`u ${c} ${h.state}`}>
        {inside}
      </span>
    );
  const roof = (h: HomeNow) => home(h, 'house', <i className={'hs ' + (kind === 'mansions' ? 'mans' : 'bung')} />);
  const s = size(kind, homes, one);
  if (!s?.floors)
    return one ? (
      <div className={`homes n${Math.min(6, homes.length)} ${kind === 'mansions' ? 'tall' : ''}`}>
        {homes.slice(0, 12).map(roof)}
      </div>
    ) : (
      <>{homes.slice(0, 1).map(roof)}</>
    );
  const { floors, wide } = s;
  return (
    <>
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
              return home(
                h,
                'w' + WIDE[h.size],
                <>
                  {bays(from, WIDE[h.size])}
                  {h.tenant || !signs ? null : <b className="let">To let</b>}
                </>,
              );
            })}
            {Array.from({ length: wide - used }, (_, k) => (
              <span key={k} className="u w1 bare" aria-hidden="true">
                {bay(used + k)}
              </span>
            ))}
          </div>
        );
      })}
    </>
  );
}
/** One property or the whole street, every window at the same scale, as large as the sky allows */
function Skyline({
  places,
  homes,
  one,
  pick,
  knock,
}: {
  places: Place[];
  homes: HomeNow[];
  one: boolean;
  pick: (id: string) => void;
  knock: (h: HomeNow) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    list = places.map((p) => {
      const l = homes.filter((h) => h.building === p.id);
      return { p, l, s: size(p.kind, l, one) };
    }),
    wide = list.reduce((a, x) => a + (x.s?.wide ?? 0), 0) + 0.8 * (list.length - 1),
    high = Math.max(1, ...list.map((x) => x.s?.high ?? 1)) + (one ? 0 : 0.2),
    key = list.map((x) => `${x.p.id}:${x.s?.wide}:${x.s?.high}`).join();
  useEffect(() => {
    const e = box.current;
    if (!e) return;
    const fit = () => {
      const room = e.parentElement!.getBoundingClientRect(),
        w = Math.max(one ? 0 : 15, Math.min(room.width / wide, room.height / high, 190));
      for (const b of e.querySelectorAll<HTMLElement>('.block'))
        b.style.width = `${Math.floor(w * Number(b.dataset.w))}px`;
      e.style.columnGap = `${Math.floor(w * 0.8)}px`;
    };
    fit();
    const see = new ResizeObserver(fit);
    see.observe(e.parentElement!);
    return () => see.disconnect();
  }, [key, wide, high, one]);
  return (
    <div className={'line' + (one ? '' : ' all')} ref={box}>
      {list.map(({ p, l, s }) =>
        !one ? (
          <button
            key={p.id}
            type="button"
            className="block"
            data-w={s?.wide}
            aria-label={`Show ${p.name}`}
            onClick={() => pick(p.id)}
          >
            <small aria-hidden="true">{p.name}</small>
            <Facade kind={p.kind} homes={l} one={false} />
          </button>
        ) : s ? (
          <div key={p.id} className="block" data-w={s.wide}>
            <Facade kind={p.kind} homes={l} one knock={knock} />
          </div>
        ) : (
          <Facade key={p.id} kind={p.kind} homes={l} one knock={knock} />
        ),
      )}
    </div>
  );
}

/** The first page of a landlord: the house in the evening, how many have paid, and who is still to pay */
export function Front({
  places,
  homes,
  bill,
  lost,
  top,
}: {
  places: Place[];
  homes: HomeNow[];
  /** Homes without a bill for this month, and the name of the month */
  bill: { ids: string[]; month: string };
  /** Payments that arrived and nobody knows whose they are */
  lost: number;
  top: ReactNode;
}) {
  const [id, setId] = useState(places[0].id),
    [q, setQ] = useState(''),
    [knock, setKnock] = useState<HomeNow | null>(null),
    place = places.find((p) => p.id === id),
    names = Object.fromEntries(places.map((p) => [p.id, p.name])),
    here = place ? homes.filter((h) => h.building === place.id) : homes,
    lived = here.filter((h) => h.tenant),
    open = lived.filter((h) => (h.owed ?? 0) > 0),
    due = open.reduce((a, h) => a + (h.owed ?? 0), 0),
    billed = lived.filter((h) => h.state !== 'new' || (h.owed ?? 0) > 0),
    paid = billed.length - open.length,
    waits = here.filter((h) => bill.ids.includes(h.id)),
    owing = [...open].sort((a, b) => (b.late ?? 0) - (a.late ?? 0) || (b.owed ?? 0) - (a.owed ?? 0)),
    found = search(homes, names, q);
  const remind = owing.length ? (
    <Remind
      key={id}
      ids={owing.map((h) => h.tenancy!).filter(Boolean)}
      label={owing.length === 1 ? 'Remind' : `Remind all ${owing.length}`}
      look="s y"
      plain
    />
  ) : null;
  const bills = waits.length ? (
    <div className="next">
      <span>
        <strong>{count(waits.length, `${bill.month} bill`)} to make</strong>
        <small>Read the meters first</small>
      </span>
      <Link className="btn s" href={`/properties/${place?.id ?? waits[0].building}`}>
        Make {waits.length === 1 ? 'it' : 'them'}
      </Link>
    </div>
  ) : null;
  const strays = lost ? (
    <div className="next">
      <span>
        <strong>{count(lost, 'payment')} without a home</strong>
        <small>Say whose it is</small>
      </span>
      <Link className="btn s" href="/todo">
        Look
      </Link>
    </div>
  ) : null;
  return (
    <div className="scene">
      <section className="air">
        {top}
        {places.length > 1 ? (
          <>
            <label className="pick phone">
              <span>{place?.name ?? 'All properties'}</span>
              <Icon name="down" />
              <select aria-label="Property" value={id} onChange={(e) => setId(e.target.value)}>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value={ALL}>All properties</option>
              </select>
            </label>
            <div className="chips desk" role="group" aria-label="Property">
              {[{ id: ALL, name: 'All' }, ...places].map((p) => (
                <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="pick">{places[0].name}</p>
        )}
        <div className="count">
          <h1 className={billed.length ? 'num' : 'num few'}>
            {billed.length ? (
              <>
                {paid} <span>of {billed.length}</span>
              </>
            ) : (
              <>
                {here.length} <span>{here.length === 1 ? 'home' : 'homes'}</span>
              </>
            )}
          </h1>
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
        <div className="view" key={id}>
          <Skyline places={place ? [place] : places} homes={here} one={!!place} pick={setId} knock={setKnock} />
        </div>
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
      <section className="owing" role={q.trim() ? 'status' : undefined}>
        {q.trim() ? (
          <>
            {found.slice(0, 30).map((h) => owes(h, `Home ${h.label}, ${names[h.building]}`))}
            {found.length ? null : <p className="none">Nobody by that name. Try the number of the home.</p>}
          </>
        ) : !lived.length ? (
          <>
            <h2>Who lives here?</h2>
            <p>Add your tenants to start billing.</p>
            <Link className="btn y" href={`/tenants/new?b=${place?.id ?? places[0].id}`}>
              Add tenants
            </Link>
          </>
        ) : !place ? (
          <>
            <div className="hh">
              <h2>Your properties</h2>
              {remind}
            </div>
            {places.map((p) => {
              const l = homes.filter((h) => h.building === p.id && h.tenant),
                b = l.filter((h) => h.state !== 'new' || (h.owed ?? 0) > 0),
                o = b.filter((h) => (h.owed ?? 0) > 0);
              return (
                <button key={p.id} type="button" className="or" onClick={() => setId(p.id)}>
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.place || count(l.length, 'tenant')}</small>
                  </span>
                  <span>
                    <b className="num">
                      {num(
                        Math.round(b.reduce((a, h) => a + Math.max(0, (h.total ?? 0) - Math.max(0, h.owed ?? 0)), 0)),
                      )}
                    </b>
                    <small className={!b.length ? '' : o.length ? 'half' : 'good'}>
                      {b.length ? `${b.length - o.length} of ${b.length} paid` : 'No bills yet'}
                    </small>
                  </span>
                </button>
              );
            })}
            {strays}
            {bills}
          </>
        ) : (
          <>
            <div className="hh">
              <h2>{owing.length ? 'Still to pay' : waits.length ? 'Time to bill' : 'Everyone has paid'}</h2>
              {remind}
            </div>
            {owing.slice(0, 4).map((h) => owes(h, `Home ${h.label}`))}
            {owing.length > 4 ? (
              <Link className="more-l" href="/properties?f=owe">
                See all {owing.length}
              </Link>
            ) : null}
            {owing.length || waits.length ? null : <p>Every light is on. Nobody to chase this month.</p>}
            {strays}
            {bills}
          </>
        )}
        {place && !q.trim() ? (
          <Link className="or open" href={`/properties/${place.id}`}>
            <span>
              <strong>Open {place.name}</strong>
            </span>
            <Icon name="right" />
          </Link>
        ) : null}
        {homes.length > 1 && !q.trim() ? (
          <Link className="or open" href="/properties">
            <span>
              <strong>All homes in a list</strong>
            </span>
            <Icon name="right" />
          </Link>
        ) : null}
      </section>
      {knock ? <HomeSheet h={knock} money close={() => setKnock(null)} /> : null}
    </div>
  );
}
