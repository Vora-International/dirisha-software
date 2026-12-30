'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { all, drop, keep, type Waiting } from '@/ui/queue';
import { Icon } from '@/ui/icon';
import { shrink } from '@/ui/kit';
import { Meter as Dial } from '@/ui/meter';
import { Plate } from '@/ui/plate';
import type { Size } from '@/lib/types';
import { units } from '@/lib/format';

export type Meter = {
  unit: string;
  label: string;
  size: Size;
  who: string;
  kind: 'water' | 'power';
  last: number | null;
  value: string;
  photo: boolean;
  changed: boolean;
  locked: boolean;
};
type Mark = { s: 'saved' | 'waiting' | 'wrong'; text?: string };
const tidy = (v: string) => v.replace(/[^\d.,]/g, '').replace(',', '.');
const right = (v?: string) => !!v && /^\d{1,8}(\.\d{1,2})?$/.test(v);

export function Readings({
  meters,
  building,
  period,
  name,
  owner,
}: {
  meters: Meter[];
  building: string;
  period: string;
  name: string;
  owner: string;
}) {
  const [val, setVal] = useState<Record<string, string>>(() =>
    Object.fromEntries(meters.map((m) => [m.unit + m.kind, m.value])),
  );
  const [mark, setMark] = useState<Record<string, Mark>>(() =>
    Object.fromEntries(meters.filter((m) => m.value).map((m) => [m.unit + m.kind, { s: 'saved' } as Mark])),
  );
  const [pic, setPic] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(meters.map((m) => [m.unit + m.kind, m.photo])),
  );
  const [swap, setSwap] = useState<Record<string, { old_end: string; new_start: string } | undefined>>({});
  const [focus, setFocus] = useState('');
  const [online, setOnline] = useState(true),
    [signIn, setSignIn] = useState(false),
    busy = useRef(false),
    again = useRef(false);

  const push = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const mine = (await all()).filter((w) => w.owner === owner && right(w.value)),
        groups = Map.groupBy
          ? [...Map.groupBy(mine, (w) => w.building + w.period).values()]
          : [
              ...mine
                .reduce(
                  (g, w) => g.set(w.building + w.period, [...(g.get(w.building + w.period) ?? []), w]),
                  new Map<string, Waiting[]>(),
                )
                .values(),
            ];
      for (const g of groups)
        for (let i = 0; i < g.length; i += 8) {
          const part = g.slice(i, i + 8),
            f = new FormData();
          f.set(
            'data',
            JSON.stringify({
              building: part[0].building,
              period: part[0].period,
              rows: part.map(({ unit_id, kind, value, old_end, new_start }) => ({
                unit_id,
                kind,
                value,
                ...(right(old_end) && right(new_start) ? { old_end, new_start } : {}),
              })),
            }),
          );
          part.forEach((w, k) => w.photo && f.set(`photo${k}`, w.photo, 'meter.jpg'));
          let r: Response;
          try {
            r = await fetch('/api/readings', { method: 'POST', body: f });
          } catch {
            setOnline(false);
            return;
          }
          setOnline(true);
          if (r.status === 401) {
            setSignIn(true);
            return;
          }
          const a = await r.json().catch(() => null);
          if (!r.ok || !a?.rows) {
            part.forEach(
              (w) =>
                w.building + w.period === building + period &&
                setMark((m) => ({
                  ...m,
                  [w.unit_id + w.kind]: { s: 'wrong', text: a?.error ?? 'That did not save. Please try again.' },
                })),
            );
            continue;
          }
          for (let k = 0; k < part.length; k++) {
            const w = part[k],
              x = a.rows[k] as { ok: boolean; error: string | null },
              now = (await all()).find((y) => y.key === w.key);
            if (now && now.at === w.at) await drop(w.key); // unless it was typed again meanwhile
            if (w.building + w.period === building + period)
              setMark((m) => ({
                ...m,
                [w.unit_id + w.kind]: x.ok ? { s: 'saved' } : { s: 'wrong', text: x.error ?? '' },
              }));
          }
        }
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        void push();
      }
    }
  }, [building, period, owner]);

  useEffect(() => {
    void (async () => {
      for (const w of await all().catch(() => []))
        if (w.owner === owner && w.building === building && w.period === period) {
          const k = w.unit_id + w.kind;
          setVal((v) => ({ ...v, [k]: w.value ?? '' }));
          if (w.photo) setPic((p) => ({ ...p, [k]: true }));
          setMark((m) => ({ ...m, [k]: { s: 'waiting' } }));
        }
      setOnline(navigator.onLine);
      void push();
    })();
    const on = () => {
        setOnline(true);
        void push();
      },
      off = () => setOnline(false),
      t = setInterval(() => navigator.onLine && void push(), 30000);
    addEventListener('online', on);
    addEventListener('offline', off);
    return () => {
      removeEventListener('online', on);
      removeEventListener('offline', off);
      clearInterval(t);
    };
  }, [push, building, period, owner]);

  const save = async (m: Meter, more: Partial<Waiting> = {}) => {
    const k = m.unit + m.kind,
      value = more.value ?? val[k],
      had = (await all().catch(() => [])).find((w) => w.key === k + period);
    if (value && !right(value))
      return setMark((x) => ({ ...x, [k]: { s: 'wrong', text: 'Please check the number.' } }));
    if (!value && !more.photo) return;
    if (value && m.last != null && !swap[k] && !more.new_start && Number(value) < m.last) {
      if (had) await drop(had.key);
      return setMark((x) => ({
        ...x,
        [k]: { s: 'wrong', text: `This is lower than the last number (${units(m.last!)}).` },
      }));
    }
    await keep({
      ...had,
      key: k + period,
      owner,
      building,
      period,
      unit_id: m.unit,
      kind: m.kind,
      value,
      ...swap[k],
      ...more,
      at: Date.now(),
    });
    setMark((x) => ({
      ...x,
      [k]: value ? { s: 'waiting' } : { s: 'wrong', text: 'Now add the number on the photo.' },
    }));
    if (value) void push();
  };
  const done = meters.filter((m) => mark[m.unit + m.kind]?.s === 'saved').length,
    wait = meters.filter((m) => mark[m.unit + m.kind]?.s === 'waiting').length;
  const homes = [...new Set(meters.map((m) => m.unit))].map((u) => meters.filter((m) => m.unit === u));
  return (
    <>
      <section className="card">
        <small>Meters read for {name}</small>
        <p className="big num">
          {done} of {meters.length}
        </p>
        <div className="pips" aria-hidden="true">
          {homes.map((h) => {
            const n = h.filter((m) => mark[m.unit + m.kind]?.s === 'saved').length;
            return <i key={h[0].unit} className={n === h.length ? 'on' : n ? 'half' : ''} />;
          })}
        </div>
        <p className="net" role="status">
          {signIn ? (
            <>
              <a href="/sign-in?next=/readings">Sign in again</a> to send {wait} {wait === 1 ? 'reading' : 'readings'}.
              They are safe on this phone.
            </>
          ) : !online ? (
            <>
              <i className="dot2" />
              No internet. Go on reading, everything is kept on this phone{wait ? ` (${wait} waiting)` : ''}.
            </>
          ) : wait ? (
            `Sending ${wait}`
          ) : (
            'Everything is saved by itself.'
          )}
        </p>
      </section>
      <div className="meters">
        {homes.map((h) => (
          <section className="meter" key={h[0].unit}>
            <header>
              <Plate label={h[0].label} size={h[0].size} />
              <span>
                <h2>{h[0].who}</h2>
              </span>
            </header>
            {h.map((m) => {
              const k = m.unit + m.kind,
                v = val[k] ?? '',
                w = mark[k],
                sw = swap[k],
                used = right(v)
                  ? sw
                    ? right(sw.old_end) && right(sw.new_start)
                      ? Number(sw.old_end) - (m.last ?? Number(sw.old_end)) + Number(v) - Number(sw.new_start)
                      : null
                    : m.last != null
                      ? Number(v) - m.last
                      : null
                  : null;
              return (
                <div className={'dial ' + (w?.s ?? '')} key={k}>
                  {focus === k ? <Dial kind={m.kind} value={v || m.last || 0} /> : null}
                  <label htmlFor={k}>
                    {m.kind === 'water' ? 'Water' : 'Electricity'}
                    <small>{m.last != null ? `Last ${units(m.last)}` : 'First reading'}</small>
                  </label>
                  <input
                    id={k}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    maxLength={11}
                    value={v}
                    disabled={m.locked}
                    onFocus={() => setFocus(k)}
                    onChange={(e) => {
                      const n = tidy(e.target.value);
                      setVal((x) => ({ ...x, [k]: n }));
                      setMark((x) => ({ ...x, [k]: undefined as unknown as Mark }));
                    }}
                    onBlur={() => (v !== m.value || w?.s !== 'saved' ? void save(m) : undefined)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const a = [...document.querySelectorAll<HTMLInputElement>('.dial > input:not(:disabled)')],
                          n = a[a.indexOf(e.currentTarget) + 1];
                        if (n) n.focus();
                        else e.currentTarget.blur();
                      }
                    }}
                  />
                  {m.locked ? (
                    <span className="shot-btn off" title="Already billed">
                      <Icon name="tick" />
                    </span>
                  ) : (
                    <label className={'shot-btn ' + (pic[k] ? 'has' : '')}>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          try {
                            const photo = await shrink(f);
                            setPic((p) => ({ ...p, [k]: true }));
                            await save(m, { photo });
                          } catch {
                            setMark((x) => ({
                              ...x,
                              [k]: { s: 'wrong', text: 'This photo could not be read. Please take it again.' },
                            }));
                          }
                        }}
                      />
                      <Icon name={pic[k] ? 'tick' : 'camera'} />
                      <span className="hide">
                        {pic[k]
                          ? 'Photo added, take a new one'
                          : `Photo of the ${m.kind === 'water' ? 'water' : 'electricity'} meter of ${m.label}`}
                      </span>
                    </label>
                  )}
                  <p>
                    {w?.s === 'wrong' ? (
                      <b>{w.text}</b>
                    ) : m.locked ? (
                      'Already billed'
                    ) : w?.s === 'waiting' ? (
                      'Waiting to send'
                    ) : used != null && used >= 0 ? (
                      `${units(used)} units used`
                    ) : (
                      ''
                    )}
                    {!m.locked && m.last != null && (w?.s === 'wrong' || sw) ? (
                      <button
                        type="button"
                        className="linkbtn"
                        onClick={() =>
                          setSwap((x) => ({ ...x, [k]: x[k] ? undefined : { old_end: '', new_start: '0' } }))
                        }
                      >
                        {sw ? 'Same meter' : 'New meter?'}
                      </button>
                    ) : null}
                  </p>
                  {sw ? (
                    <div className="swap">
                      <label>
                        Old meter ended at
                        <input
                          inputMode="decimal"
                          value={sw.old_end}
                          onChange={(e) => setSwap((x) => ({ ...x, [k]: { ...sw, old_end: tidy(e.target.value) } }))}
                        />
                      </label>
                      <label>
                        New one began at
                        <input
                          inputMode="decimal"
                          value={sw.new_start}
                          onChange={(e) => setSwap((x) => ({ ...x, [k]: { ...sw, new_start: tidy(e.target.value) } }))}
                        />
                      </label>
                      <button type="button" className="btn quiet" onClick={() => void save(m, sw)}>
                        Save
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
