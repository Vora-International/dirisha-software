'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { State } from '@/lib/act';
import { monthName, step } from '@/lib/format';
import {
  explore,
  GROUPS,
  groupsFor,
  MEASURES,
  report,
  REPORTS,
  toSheet,
  view,
  type Books,
  type ReportName,
  type Spec,
} from '@/lib/report';
import { KIND, SIZE, type Kind, type Size } from '@/lib/types';
import { Icon } from '@/ui/icon';
import { Choice, Field, Form, Go } from '@/ui/kit';
import { download, EXCEL, ReportCard } from '@/ui/report-card';
import { Remind } from '@/ui/remind';

type Act = (s: State, f: FormData) => Promise<State>;
type Ask = { r: string; b: string; kind: string; size: string; from: string; to: string };
const TIME = {
  '1': 'This month',
  last: 'Last month',
  '3': '3 months',
  '6': '6 months',
  '12': '12 months',
  year: 'This year',
  own: 'Choose months',
} as const;
type Time = keyof typeof TIME;
const AS = { bars: 'Bars', rows: 'Lines side by side', line: 'Curve', donut: 'Ring' } as const;

export function Reports({
  k,
  last,
  first,
  saveChart,
  cancelCost,
}: {
  k: Books;
  last: string;
  first: Ask;
  saveChart: (name: string, spec: object) => Promise<State>;
  cancelCost: Act;
}) {
  const router = useRouter(),
    range = (t: Time): [string, string] =>
      t === '1'
        ? [last, last]
        : t === 'last'
          ? [step(last, -1), step(last, -1)]
          : t === 'year'
            ? [last.slice(0, 4) + '-01', last]
            : [step(last, 1 - Number(t)), last];
  const [q, setQ] = useState(() => ({
    r: (Object.hasOwn(REPORTS, first.r) || first.r === 'make' ? first.r : 'sum') as ReportName | 'make',
    b: k.buildings.some((b) => b.id === first.b) ? first.b : '',
    kind: Object.hasOwn(KIND, first.kind) ? first.kind : '',
    size: Object.hasOwn(SIZE, first.size) ? first.size : '',
    time: (first.from ? 'own' : '6') as Time,
    from: first.from || step(last, -5),
    to: first.to || last,
  }));
  const [spec, setSpec] = useState<Spec>({ of: 'got', by: 'size', as: 'rows' }),
    [name, setName] = useState(''),
    [said, setSaid] = useState<State>(null),
    [cost, setCost] = useState('');
  const change = (x: Partial<typeof q>) => {
    const n = { ...q, ...x };
    if (x.time && x.time !== 'own') [n.from, n.to] = range(x.time);
    if (n.from > n.to) [n.from, n.to] = [n.to, n.from];
    setQ(n);
    const u = new URLSearchParams({ r: n.r });
    for (const key of ['b', 'kind', 'size'] as const) if (n[key]) u.set(key, n[key]);
    if (n.time === 'own') {
      u.set('from', n.from);
      u.set('to', n.to);
    }
    // Filters work on what is here already. Only older months are fetched
    if (n.from < k.from.slice(0, 7) || n.to > k.to.slice(0, 7)) router.replace('/reports?' + u, { scroll: false });
    else history.replaceState(null, '', '/reports?' + u);
  };
  const v = useMemo(() => view(k, q), [k, q]),
    r = useMemo(() => (q.r === 'make' ? null : report(q.r, v)), [q.r, v]),
    made = useMemo(() => (q.r === 'make' ? explore(v, spec) : null), [q.r, v, spec]);
  const title = q.r === 'make' ? 'My chart' : REPORTS[q.r],
    when = q.from === q.to ? monthName(q.from) : `${monthName(q.from)} to ${monthName(q.to)}`,
    where =
      [q.b && v.building(q.b).name, q.kind && KIND[q.kind as Kind], q.size && SIZE[q.size as Size]]
        .filter(Boolean)
        .join(', ') || 'All properties';
  const excel = async () => {
    const cards = (r?.cards ?? (made ? [made] : [])).filter((c) => c.table?.rows.length),
      { xlsx } = await import('@/lib/xlsx');
    const about = {
      name: 'About',
      head: ['Report', title],
      money: [false, true],
      rows: [
        ['Properties', where],
        ['Months', when],
        ['Made on', k.today],
        ...(r?.kpis.map((x) => [x.name, x.value]) ?? []),
      ],
    };
    download(
      `Dirisha ${title} ${q.from} ${q.to}.xlsx`,
      xlsx([about, ...cards.map((c) => toSheet(c.title, c.table!))]),
      EXCEL,
    );
  };
  const kinds = (Object.keys(KIND) as Kind[]).filter((x) => k.buildings.some((b) => b.kind === x)),
    sizes = (Object.keys(SIZE) as Size[]).filter((x) => k.units.some((u) => u.size === x)),
    pick = (label: string, key: 'b' | 'kind' | 'size', all: string, l: [string, string][]) =>
      l.length > 1 ? (
        <select
          aria-label={label}
          className={q[key] ? 'set' : ''}
          value={q[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        >
          <option value="">{all}</option>
          {l.map(([id, n]) => (
            <option key={id} value={id}>
              {n}
            </option>
          ))}
        </select>
      ) : null;
  const chosen = cost ? k.costs.find((c) => c.id === cost) : null;
  return (
    <>
      <div className="filters">
        {pick(
          'Property',
          'b',
          'All properties',
          k.buildings.map((b) => [b.id, b.name]),
        )}
        {pick(
          'Kind of property',
          'kind',
          'All kinds',
          kinds.map((x) => [x, KIND[x]]),
        )}
        {pick(
          'Kind of home',
          'size',
          'All homes',
          sizes.map((x) => [x, SIZE[x]]),
        )}
        <select aria-label="Months" value={q.time} onChange={(e) => change({ time: e.target.value as Time })}>
          {Object.entries(TIME).map(([t, n]) => (
            <option key={t} value={t}>
              {n}
            </option>
          ))}
        </select>
        {q.time === 'own' ? (
          <>
            <input
              type="month"
              aria-label="From"
              value={q.from}
              min="2015-01"
              max={step(last, 2)}
              onChange={(e) => e.target.value && change({ from: e.target.value })}
            />
            <input
              type="month"
              aria-label="To"
              value={q.to}
              min="2015-01"
              max={step(last, 2)}
              onChange={(e) => e.target.value && change({ to: e.target.value })}
            />
          </>
        ) : null}
        {q.b || q.kind || q.size ? (
          <button type="button" className="linkbtn" onClick={() => change({ b: '', kind: '', size: '' })}>
            Clear
          </button>
        ) : null}
        <span />
        <button type="button" className="btn s" onClick={() => void excel()}>
          <Icon name="save" />
          Excel file
        </button>
        <button type="button" className="btn s lap" onClick={() => print()}>
          Print or PDF
        </button>
      </div>
      <div className="chips" role="group" aria-label="Report">
        {Object.entries(REPORTS).map(([id, n]) => (
          <button key={id} type="button" aria-pressed={q.r === id} onClick={() => change({ r: id as ReportName })}>
            {n}
          </button>
        ))}
        <button type="button" aria-pressed={q.r === 'make'} onClick={() => change({ r: 'make' })}>
          Make your own
        </button>
      </div>
      <p className="hide" role="status">
        {title}, {where}, {when}
      </p>
      <p className="mut printonly">
        {title}. {where}. {when}.
      </p>
      {r ? (
        <>
          <div className="kpis">
            {r.kpis.map((x) => (
              <div key={x.name}>
                <small>{x.name}</small>
                <strong className={'num ' + (x.tone === 'grn' ? 'grn' : x.tone === 'red' ? 'redt' : '')}>
                  {x.value}
                </strong>
                <small>{x.sub}</small>
              </div>
            ))}
          </div>
          {q.r === 'cost' ? (
            <div className="filters">
              <Go href={'/costs/new' + (q.b ? `?b=${q.b}` : '')} kind="s" icon="plus">
                Add a cost
              </Go>
            </div>
          ) : null}
          <div className="cards">
            {r.cards.map((c) => (
              <ReportCard
                key={q.r + c.title}
                card={c}
                name={`Dirisha ${title}`}
                extra={
                  c.ids?.length ? (
                    <Remind key={c.ids.length} ids={c.ids} label={`Remind ${c.ids.length}`} small />
                  ) : null
                }
                onGo={(go) => go.startsWith('cost:') && setCost(go.slice(5))}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="cards">
          <section className="card">
            <h2>What do you want to know?</h2>
            <div className="form">
              <Pick
                label="Show"
                value={spec.of}
                l={Object.entries(MEASURES).map(([id, x]) => [id, x[0]])}
                on={(of) =>
                  setSpec((o) => ({
                    ...o,
                    of: of as Spec['of'],
                    by: groupsFor(of as Spec['of']).includes(o.by) ? o.by : 'month',
                  }))
                }
              />
              <Pick
                label="For each"
                value={spec.by}
                l={groupsFor(spec.of).map((g) => [g, GROUPS[g]])}
                on={(by) =>
                  setSpec((o) => ({
                    ...o,
                    by: by as Spec['by'],
                    as: by === 'month' && o.as === 'rows' ? 'bars' : o.as,
                  }))
                }
              />
              <Pick
                label="As"
                value={spec.as}
                l={Object.entries(AS)}
                on={(as) => setSpec((o) => ({ ...o, as: as as Spec['as'] }))}
              />
              <Field
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={made!.title}
                maxLength={60}
              />
              <button
                type="button"
                className="btn quiet"
                onClick={async () => {
                  setSaid(
                    await saveChart(name.trim() || made!.title.slice(0, 60), spec).catch(() => ({
                      error: 'There is no connection. Please try again.',
                    })),
                  );
                }}
              >
                <Icon name="pin" />
                Keep on my first page
              </button>
              <p className={said?.error ? 'bad' : 'good'} role="status">
                {said?.error ?? said?.ok ?? ''}
              </p>
            </div>
          </section>
          <ReportCard key={spec.of + spec.by + spec.as} card={{ ...made!, wide: false }} name="Dirisha" />
        </div>
      )}
      {chosen ? (
        <dialog className="sheet" ref={(d) => void (d && !d.open && d.showModal())} onClose={() => setCost('')}>
          <div className="sheet-in">
            <header>
              <h2>Cancel this cost?</h2>
              <button type="button" className="rb x" aria-label="Close" onClick={() => setCost('')}>
                <Icon name="close" />
              </button>
            </header>
            <Form action={cancelCost} label="Cancel the cost" kind="danger">
              <p>
                {chosen.note || 'This cost'}, KSh {chosen.amount.toLocaleString('en-US')}. It stops counting in your
                reports and stays in the history.
              </p>
              <input type="hidden" name="id" value={chosen.id} />
              <Field label="Why?" name="why" placeholder="Entered twice" required />
            </Form>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
const Pick = ({
  label,
  value,
  l,
  on,
}: {
  label: string;
  value: string;
  l: [string, string][];
  on: (v: string) => void;
}) => (
  <Choice label={label} value={value} onChange={(e) => on(e.target.value)}>
    {l.map(([id, n]) => (
      <option key={id} value={id}>
        {n}
      </option>
    ))}
  </Choice>
);
