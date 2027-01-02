'use client';
import { useState } from 'react';
import Link from '@/ui/link';
import { initials, monthName, shortDay, num } from '@/lib/format';
import { PLATE, SIZE, STATE, type HomeNow, type Kind, type Size, type State } from '@/lib/types';
import { said } from './owes';
import { Window } from './window';
import { homeRow } from './home-row';
import { Icon } from './icon';
import { Tag } from './plate';

/** How many windows wide a home is: a one bedroom home is one window, three bedrooms are three */
export const WIDE: Record<Size, number> = {
  single: 1,
  studio: 1,
  '1br': 1,
  '2br': 2,
  '3br': 3,
  '4br': 4,
  '5br': 4,
  shop: 2,
};
/** One window of the wall. The photo has five; every second time it is mirrored, so the wall never shows where it begins again */
export const bay = (i: number) => {
  const k = i % 10;
  return <i key={i} className={k < 5 ? 'bay c' + k : `bay c${9 - k} flip`} />;
};
/** With more empty homes than this, signs would cover the house */
export const SIGNS = 3;
/** A property as it looks from the street. Light in the window means the rent is in */
export function Street({ kind, homes, money }: { kind: Kind; homes: HomeNow[]; money: boolean }) {
  const [only, setOnly] = useState<State | 'all'>('all'),
    [size, setSize] = useState<Size | 'all'>('all'),
    [look, setLook] = useState<'map' | 'list'>('map'),
    [knock, setKnock] = useState<HomeNow | null>(null);
  const has = (h: HomeNow) => (only === 'all' || h.state === only) && (size === 'all' || h.size === size),
    count = (s: State) => homes.filter((h) => h.state === s).length,
    sizes = (Object.keys(SIZE) as Size[]).filter((z) => homes.some((h) => h.size === z)),
    tall = kind === 'apartments' || kind === 'flats',
    floors = [...new Set(homes.map((h) => h.floor))].sort((a, b) => b - a),
    widest = Math.max(
      1,
      ...floors.map((f) => homes.filter((h) => h.floor === f).reduce((a, h) => a + WIDE[h.size], 0)),
    );
  const home = (h: HomeNow, inside: React.ReactNode, c = '') => (
    <button
      key={h.id}
      type="button"
      className={`u w${WIDE[h.size]} ${h.state} ${has(h) ? '' : 'dim'} ${c}`}
      aria-label={`${h.label} ${PLATE[h.size]}, ${h.tenant ? `${h.tenant}, ${STATE[h.state]}` : 'To let'}`}
      onClick={() => setKnock(h)}
    >
      {inside}
      {tall && !h.tenant && count('empty') <= SIGNS ? <b className="let">To let</b> : null}
      <span className="lab">
        {h.label} <small>{PLATE[h.size]}</small>
      </span>
    </button>
  );
  const bays = (from: number, n: number) => Array.from({ length: n }, (_, i) => bay(from + i));
  return (
    <>
      {homes.length > 3 && homes.some((h) => h.tenant) ? (
        <div className="chips noprint" role="group" aria-label="Show only">
          <button
            type="button"
            aria-pressed={only === 'all' && size === 'all'}
            onClick={() => (setOnly('all'), setSize('all'))}
          >
            All {homes.length}
          </button>
          {(Object.keys(STATE) as State[]).filter(count).map((s) => (
            <button key={s} type="button" aria-pressed={only === s} onClick={() => setOnly(only === s ? 'all' : s)}>
              {STATE[s]} {count(s)}
            </button>
          ))}
          {sizes.length > 1
            ? sizes.map((z) => (
                <button key={z} type="button" aria-pressed={size === z} onClick={() => setSize(size === z ? 'all' : z)}>
                  {SIZE[z]} {homes.filter((h) => h.size === z).length}
                </button>
              ))
            : null}
        </div>
      ) : null}
      <div className="seg on-bg phone noprint" role="group" aria-label="Show as">
        {(['map', 'list'] as const).map((l) => (
          <button key={l} type="button" aria-pressed={look === l} onClick={() => setLook(l)}>
            {l === 'map' ? 'Building' : 'List'}
          </button>
        ))}
      </div>
      <div className={`streets only-${look}`}>
        <div className="v-map">
          <div className={'card map' + (tall ? '' : ' yard')}>
            {tall ? (
              <>
                <i className="tank" />
                <div className={'fac ' + (widest > 7 ? 'many' : '')}>
                  <div>
                    <div className="floor par">{bays(0, widest)}</div>
                    {floors.map((f, i) => {
                      let at = 0;
                      const l = homes.filter((h) => h.floor === f),
                        used = l.reduce((a, h) => a + WIDE[h.size], 0),
                        ground = i === floors.length - 1;
                      return (
                        <div key={f} className={`floor ${ground ? 'gf' : i === 0 ? 'top' : 'midf'}`}>
                          {l.map((h) => {
                            const x = home(h, bays(at, WIDE[h.size]));
                            at += WIDE[h.size];
                            return x;
                          })}
                          {/* a floor with fewer homes: the wall goes on */}
                          {Array.from({ length: widest - used }, (_, k) => (
                            <span key={k} className="u w1 empty" aria-hidden="true">
                              {bays(used + k, 1)}
                            </span>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className={'plot ' + (homes.length === 1 ? 'one' : '')}>
                {homes.map((h) => home(h, <i className={'hs ' + (kind === 'mansions' ? 'mans' : 'bung')} />, 'house'))}
              </div>
            )}
          </div>
          <div className="key" hidden={homes.every((h) => !h.tenant)}>
            <span>
              <i className="on" />
              Paid
            </span>
            <span>
              <i className="half" />A part
            </span>
            <span>
              <i className="off" />
              Not paid
            </span>
          </div>
        </div>
        <div className="card v-list">
          {homes.filter(has).map((h) => homeRow(h, money))}
          {homes.some(has) ? null : <p className="none">No home like that.</p>}
        </div>
      </div>
      {knock ? <HomeSheet h={knock} money={money} close={() => setKnock(null)} /> : null}
    </>
  );
}
/** A tap on a window: who lives there and what is open, in short */
export function HomeSheet({ h, money, close }: { h: HomeNow; money: boolean; close: () => void }) {
  const owed = h.owed ?? 0,
    now = said(h);
  return (
    <Window key={h.id} label={h.label} state={h.state} close={close}>
      <div className="brief">
        <h2>{h.tenant ?? 'Nobody lives here'}</h2>
        <p>
          Home {h.label}, {SIZE[h.size].toLowerCase()}
        </p>
        {money ? (
          <p className="big num">
            <small>KSh</small>
            {num(Math.abs(owed || (h.tenant ? (h.total ?? h.rent ?? 0) : (h.rent ?? 0))))}
          </p>
        ) : null}
        {money ? (
          <p className={now.tone}>
            {owed < 0
              ? 'paid ahead'
              : !h.tenant
                ? 'rent a month'
                : now.text === 'late'
                  ? 'It is late'
                  : now.text.charAt(0).toUpperCase() + now.text.slice(1)}
          </p>
        ) : h.tenant ? null : (
          <p>To let</p>
        )}
        {h.tenant ? (
          <dl className="facts">
            {money ? (
              <div>
                <dt>Rent</dt>
                <dd className="num">{num(h.rent ?? 0)}</dd>
              </div>
            ) : null}
            {h.since ? (
              <div>
                <dt>Here since</dt>
                <dd>{monthName(h.since.slice(0, 7))}</dd>
              </div>
            ) : null}
            {h.moving ? (
              <div>
                <dt>Leaves</dt>
                <dd>{shortDay(h.moving)}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        <div className="btns">
          {h.phone ? (
            <a className="btn quiet" href={`tel:${h.phone.replace(/[^\d+]/g, '')}`}>
              Call
            </a>
          ) : null}
          <Link className="btn" href={`/home/${h.id}`}>
            See everything
          </Link>
        </div>
      </div>
      {money && h.tenancy && owed > 0 ? (
        <div className="strip">
          <strong>Did they pay?</strong>
          <Link className="btn y" href={`/payments/new?t=${h.tenancy}`}>
            Mark as paid
          </Link>
        </div>
      ) : null}
    </Window>
  );
}
