'use client';
import { useState } from 'react';
import { initials, num } from '@/lib/format';
import type { HomeNow } from '@/lib/types';
import { search } from './find';
import { Icon } from './icon';
import { owes } from './owes';

const SHOW = { all: 'All', owe: 'Not paid', paid: 'Paid', empty: 'Empty' } as const;
type Show = keyof typeof SHOW;
const fits = (h: HomeNow, s: Show) =>
  s === 'all' ||
  (s === 'empty'
    ? !h.tenant
    : !!h.tenant && (s === 'owe' ? (h.owed ?? 0) > 0 : (h.owed ?? 0) <= 0 && h.state !== 'new'));
/** Every home as a list: who owes comes first */
export function HomesList({
  homes,
  places,
  first,
}: {
  homes: HomeNow[];
  places: { id: string; name: string }[];
  first: Show;
}) {
  const [q, setQ] = useState(''),
    [b, setB] = useState(''),
    [show, setShow] = useState<Show>(first),
    names = Object.fromEntries(places.map((p) => [p.id, p.name])),
    here = homes.filter((h) => !b || h.building === b),
    list = q.trim()
      ? search(homes, names, q)
      : here
          .filter((h) => fits(h, show))
          .sort((x, y) => Number((y.owed ?? 0) > 0) - Number((x.owed ?? 0) > 0) || (y.late ?? 0) - (x.late ?? 0)),
    lived = here.filter((h) => h.tenant),
    billed = lived.filter((h) => h.state !== 'new'),
    owe = lived.filter((h) => (h.owed ?? 0) > 0),
    sum = (l: HomeNow[], f: (h: HomeNow) => number) => num(Math.round(l.reduce((a, h) => a + f(h), 0)));
  return (
    <>
      <label className="seek">
        <Icon name="find" />
        <input
          type="search"
          aria-label="Find a tenant, a home or a phone number"
          placeholder="Find a tenant or a home"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {billed.length ? (
        <div className="facts desk">
          <div>
            <small>Paid</small>
            <b className="num good">
              {billed.length - owe.length} of {billed.length}
            </b>
          </div>
          <div>
            <small>Money in</small>
            <b className="num">{sum(billed, (h) => Math.max(0, (h.total ?? 0) - Math.max(0, h.owed ?? 0)))}</b>
          </div>
          <div>
            <small>Still to come</small>
            <b className={'num ' + (owe.length ? 'bad' : '')}>{sum(owe, (h) => h.owed ?? 0)}</b>
          </div>
          <div>
            <small>Empty</small>
            <b className="num">{here.length - lived.length}</b>
          </div>
        </div>
      ) : null}
      <div className="sift">
        {places.length > 1 ? (
          <label className="drop">
            <select aria-label="Property" value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">All properties</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="seg dark-on" role="group" aria-label="Show only">
          {(Object.keys(SHOW) as Show[]).map((s) => (
            <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)}>
              {SHOW[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="people" role="status">
        {list
          .slice(0, 200)
          .map((h) =>
            owes(
              h,
              `${h.label}${places.length > 1 ? `, ${names[h.building]}` : ''}`,
              h.tenant ? initials(h.tenant) : '',
            ),
          )}
        {list.length ? null : (
          <p className="none">{q.trim() ? 'Nobody and no home by that name.' : 'No home like that.'}</p>
        )}
      </div>
    </>
  );
}
