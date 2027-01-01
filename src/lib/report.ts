// Every number of the dashboard and the reports is worked out here, from one set of books. Used by the pages and by the tests
import { num, shortDay, step } from './format';
import { COST, ISSUE, KIND, SIZE, STATE, type Kind, type Size, type State } from './types';
import type { Cell, Sheet } from './xlsx';

export type Books = {
  today: string;
  from: string;
  to: string;
  buildings: { id: string; name: string; kind: Kind; place: string }[];
  units: { id: string; b: string; label: string; size: Size; rent: number; from: string; to: string | null }[];
  tenants: {
    id: string;
    u: string;
    name: string;
    phone: string;
    rent: number;
    deposit: number;
    from: string;
    to: string | null;
    balance: number;
  }[];
  bills: {
    id: string;
    t: string;
    u: string;
    m: string;
    no: number;
    due: string;
    rent: number;
    service: number;
    water: number;
    wu: number;
    power: number;
    pu: number;
    wifi: number;
    extra: number;
    total: number;
    left: number;
    settled: string | null;
  }[];
  parts: [string, string, number][];
  owe: { t: string; due: string; m: string; left: number }[];
  pays: { id: string; t: string; no: number; on: string; amount: number; how: string; ref: string }[];
  costs: {
    id: string;
    b: string;
    u: string | null;
    on: string;
    kind: keyof typeof COST;
    note: string;
    amount: number;
  }[];
  issues: {
    id: string;
    u: string;
    b: string;
    kind: keyof typeof ISSUE;
    body: string;
    state: 'sent' | 'seen' | 'done';
    on: string;
    done: string | null;
  }[];
};
export type Filter = { b: string; kind: string; size: string; from: string; to: string };
export type Kindof = 't' | 'n' | '$' | '%' | 's' | 'd';
export type Table = {
  cols: { name: string; as: Kindof; tone?: 'grn' | 'red' }[];
  rows: { c: Cell[]; go?: string }[];
  foot?: Cell[];
};
export type Tone = 'grn' | 'ny' | 'red' | 'ink' | 'blue' | 'lamp' | 'teal' | 'mut';
export type Chart = {
  type: 'bars' | 'line' | 'rows' | 'donut';
  labels: string[];
  series: { name: string; tone: Tone; values: number[] }[];
  as: '$' | 'n' | '%';
};
export type Card = { title: string; note?: string; chart?: Chart; table?: Table; wide?: boolean; ids?: string[] };
export type Report = { kpis: { name: string; value: string; sub?: string; tone?: Tone }[]; cards: Card[] };

const HOW: Record<string, string> = {
  mpesa: 'M-Pesa',
  airtel: 'Airtel Money',
  bank: 'Bank',
  cash: 'Cash',
  deposit: 'Deposit',
  other: 'Other',
};
export const cents = (n: number) => Math.round(n * 100) / 100;
export const sum = <T>(l: T[], f: (x: T) => number) => cents(l.reduce((a, x) => a + Number(f(x)), 0));
const whole = (n: number) => num(Math.round(n));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const months = (a: string, b: string) => {
  const l = [];
  for (let m = a; m <= b && l.length < 60; m = step(m, 1)) l.push(m);
  return l;
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const mon = (m: string) => MON[Number(m.slice(5, 7)) - 1];
const monFull = (m: string) => `${mon(m)} ${m.slice(0, 4)}`;
export const shown = (v: Cell, as: Kindof): string =>
  v == null || v === ''
    ? ''
    : as === '$'
      ? num(v)
      : as === 'n'
        ? Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })
        : as === '%'
          ? `${v}%`
          : as === 's'
            ? (STATE[v as State] ?? String(v))
            : as === 'd'
              ? shortDay(String(v))
              : String(v);
/** A table as a sheet for Excel: numbers stay numbers */
export const toSheet = (name: string, t: Table): Sheet => ({
  name,
  head: t.cols.map((c) => (c.as === '%' ? c.name + ' %' : c.name)),
  money: t.cols.map((c) => c.as === '$'),
  rows: t.rows.map((r) => r.c.map((v, i) => (t.cols[i].as === 's' ? shown(v, 's') : v))),
  foot: t.foot,
});

/** The books as the filter shows them. Everything below counts from this, so two reports can never disagree */
export function view(k: Books, f: Filter) {
  const buildings = new Map(k.buildings.map((b) => [b.id, b])),
    allUnits = new Map(k.units.map((u) => [u.id, u])),
    allTenants = new Map(k.tenants.map((t) => [t.id, t]));
  const okB = (id: string) => (!f.b || id === f.b) && (!f.kind || buildings.get(id)?.kind === f.kind),
    okU = (id: string) => {
      const u = allUnits.get(id);
      return !!u && okB(u.b) && (!f.size || u.size === f.size);
    },
    okT = (id: string) => okU(allTenants.get(id)?.u ?? ''),
    okM = (m: string) => m >= f.from && m <= f.to;
  return {
    k,
    f,
    months: months(f.from, f.to),
    building: (id: string) => buildings.get(id)!,
    unit: (id: string) => allUnits.get(id)!,
    tenant: (id: string) => allTenants.get(id)!,
    buildings: k.buildings.filter((b) => okB(b.id) && k.units.some((u) => u.b === b.id && okU(u.id))),
    units: k.units.filter((u) => okU(u.id)),
    live: k.units.filter((u) => okU(u.id) && !u.to),
    tenants: k.tenants.filter((t) => okU(t.u)),
    now: k.tenants.filter((t) => okU(t.u) && t.from <= k.today && (!t.to || t.to > k.today)),
    bills: k.bills.filter((b) => okU(b.u) && okM(b.m)),
    pays: k.pays.filter((p) => okT(p.t) && okM(p.on.slice(0, 7))),
    owe: k.owe.filter((o) => okT(o.t)),
    // With a size chosen only the costs of those homes count: a tank for the whole house belongs to no size
    costs: k.costs.filter((c) => okM(c.on.slice(0, 7)) && (c.u ? okU(c.u) : okB(c.b) && !f.size)),
    issues: k.issues.filter((i) => okU(i.u)),
  };
}
export type View = ReturnType<typeof view>;
const got = (b: { total: number; left: number }) => cents(b.total - b.left);
/** Homes with somebody in them during a month */
const livedIn = (v: View, m: string) => {
  const end = m + '-31',
    begin = m + '-01';
  return v.units.filter((u) => v.tenants.some((t) => t.u === u.id && t.from <= end && (!t.to || t.to > begin)));
};
const existed = (v: View, m: string) =>
  v.units.filter((u) => {
    // A home counts from the day it was added, or from its first tenant if that was earlier
    const first = v.tenants.filter((t) => t.u === u.id).reduce((a, t) => (t.from < a ? t.from : a), u.from);
    return first <= m + '-31' && (!u.to || u.to > m + '-01');
  });
const total = (rows: Table['rows'], cols: Table['cols'], label = 'All'): Cell[] =>
  cols.map((c, i) => (i === 0 ? label : c.as === '$' ? sum(rows, (r) => Number(r.c[i] ?? 0)) : ''));
const table = (cols: Table['cols'], rows: Table['rows'], foot = true): Table => ({
  cols,
  rows,
  foot: foot && rows.length > 1 ? total(rows, cols) : undefined,
});
const T = (name: string, as: Kindof = 't', tone?: 'grn' | 'red') => ({ name, as, tone });
const by = <X>(l: X[], f: (x: X) => string) => {
  const m = new Map<string, X[]>();
  for (const x of l) m.set(f(x), [...(m.get(f(x)) ?? []), x]);
  return m;
};
const state = (v: View, left: number, due: string, paid: number): State =>
  left <= 0 ? 'paid' : due < v.k.today ? 'late' : paid > 0 ? 'part' : 'due';

export const REPORTS = {
  sum: 'Overview',
  roll: 'Rent roll',
  owe: 'Who owes',
  homes: 'Empty homes',
  use: 'Water and electricity',
  pay: 'Payments',
  cost: 'Costs',
  tenants: 'Tenants',
  repairs: 'Repairs',
  deposits: 'Deposits',
  tax: 'Tax guide',
} as const;
export type ReportName = keyof typeof REPORTS;

export const split = (v: View) => {
  const billed = sum(v.bills, (b) => b.total),
    left = sum(v.bills, (b) => b.left),
    late = sum(
      v.bills.filter((b) => b.due < v.k.today),
      (b) => b.left,
    );
  return {
    billed,
    got: cents(billed - left),
    late,
    not: cents(left - late),
    left,
    costs: sum(v.costs, (c) => c.amount),
  };
};
export const monthly = (v: View): Chart => ({
  type: 'bars',
  as: '$',
  labels: v.months,
  series: [
    {
      name: 'Collected',
      tone: 'grn',
      values: v.months.map((m) =>
        sum(
          v.bills.filter((b) => b.m === m),
          got,
        ),
      ),
    },
    {
      name: 'Not collected',
      tone: 'ny',
      values: v.months.map((m) =>
        sum(
          v.bills.filter((b) => b.m === m),
          (b) => b.left,
        ),
      ),
    },
  ],
});
/** Homes that used clearly more than they usually do: often a leak, or a wrong number */
export function unusual(v: View) {
  const last = v.f.to,
    out: { u: string; kind: 'Water' | 'Electricity'; now: number; usual: number; more: number }[] = [];
  for (const [u, l] of by(v.bills, (b) => b.u)) {
    const now = l.find((b) => b.m === last),
      old = l.filter((b) => b.m < last && b.t === now?.t);
    if (!now || old.length < 2) continue;
    for (const [kind, key] of [
      ['Water', 'wu'],
      ['Electricity', 'pu'],
    ] as const) {
      const usual = sum(old, (b) => b[key]) / old.length,
        more = pct(now[key] - usual, usual);
      if (usual > 0 && more >= 25) out.push({ u, kind, now: now[key], usual: cents(usual), more });
    }
  }
  return out.sort((a, b) => b.more - a.more);
}

const MAKE: Record<ReportName, (v: View) => Report> = {
  sum: (v) => {
    const s = split(v),
      at = (m: string) => v.bills.filter((b) => b.m === m),
      spent = (m: string) =>
        sum(
          v.costs.filter((c) => c.on.startsWith(m)),
          (c) => c.amount,
        );
    const from: [string, Tone, number][] = (
      [
        ['Rent', 'ink', sum(v.bills, (b) => b.rent)],
        ['Water', 'blue', sum(v.bills, (b) => b.water)],
        ['Electricity', 'lamp', sum(v.bills, (b) => b.power)],
        ['Wi-Fi', 'teal', sum(v.bills, (b) => b.wifi)],
        ['Service', 'grn', sum(v.bills, (b) => b.service)],
        ['Other', 'mut', sum(v.bills, (b) => b.extra)],
      ] as [string, Tone, number][]
    ).filter((x) => x[2]);
    const group = (keys: [string, string][], f: (b: Books['bills'][number]) => string) =>
      keys.map(([id, name]) => {
        const l = v.bills.filter((b) => f(b) === id);
        return { id, name, billed: sum(l, (b) => b.total), got: sum(l, got), left: sum(l, (b) => b.left) };
      });
    const props = group(
        v.buildings.map((b) => [b.id, b.name]),
        (b) => v.unit(b.u).b,
      ),
      sizes = group(
        (Object.keys(SIZE) as Size[]).filter((z) => v.units.some((u) => u.size === z)).map((z) => [z, SIZE[z]]),
        (b) => v.unit(b.u).size,
      );
    const bars = (l: typeof props): Chart => ({
      type: 'rows',
      as: '$',
      labels: l.map((x) => x.name),
      series: [
        { name: 'Collected', tone: 'grn', values: l.map((x) => x.got) },
        { name: 'Not collected', tone: 'ny', values: l.map((x) => x.left) },
      ],
    });
    return {
      kpis: [
        { name: 'Billed', value: whole(s.billed), sub: `${v.bills.length} ${v.bills.length === 1 ? 'bill' : 'bills'}` },
        { name: 'Collected', value: whole(s.got), sub: `${pct(s.got, s.billed)}% of the bills`, tone: 'grn' },
        {
          name: 'Not collected',
          value: whole(s.left),
          sub: s.late ? `${whole(s.late)} is late` : 'Nothing is late',
          tone: s.left ? 'red' : 'ink',
        },
        { name: 'Left after costs', value: whole(s.got - s.costs), sub: `${whole(s.costs)} in costs` },
      ],
      cards: [
        {
          title: 'Collected each month',
          chart: monthly(v),
          table: table(
            [T('Month'), T('Billed', '$'), T('Collected', '$', 'grn'), T('Not collected', '$', 'red'), T('Share', '%')],
            v.months.map((m) => {
              const b = sum(at(m), (x) => x.total),
                g = sum(at(m), got);
              return { c: [monFull(m), b, g, cents(b - g), pct(g, b)] };
            }),
          ),
        },
        {
          title: 'Where the money comes from',
          chart: {
            type: 'donut',
            as: '$',
            labels: from.map((x) => x[0]),
            series: from.map(([name, tone, n]) => ({ name, tone, values: [n] })),
          },
          table: table(
            [T('What'), T('Billed', '$'), T('Share', '%')],
            from.map((x) => ({ c: [x[0], x[2], pct(x[2], s.billed)] })),
          ),
        },
        {
          title: 'After costs',
          chart: {
            type: 'line',
            as: '$',
            labels: v.months,
            series: [
              { name: 'Collected', tone: 'grn', values: v.months.map((m) => sum(at(m), got)) },
              { name: 'Costs', tone: 'red', values: v.months.map(spent) },
            ],
          },
          table: table(
            [T('Month'), T('Collected', '$', 'grn'), T('Costs', '$'), T('Left', '$')],
            v.months.map((m) => ({ c: [monFull(m), sum(at(m), got), spent(m), cents(sum(at(m), got) - spent(m))] })),
          ),
        },
        {
          title: 'By kind of home',
          chart: bars(sizes),
          table: table(
            [
              T('Kind of home'),
              T('Homes', 'n'),
              T('Usual rent', '$'),
              T('Billed', '$'),
              T('Collected', '$', 'grn'),
              T('Not collected', '$', 'red'),
            ],
            sizes.map((x) => {
              const l = v.live.filter((u) => u.size === x.id);
              return {
                c: [
                  x.name,
                  l.length,
                  l.length ? Math.round(sum(l, (u) => u.rent) / l.length) : 0,
                  x.billed,
                  x.got,
                  x.left,
                ],
              };
            }),
            false,
          ),
        },
        {
          title: 'By property',
          wide: true,
          chart: bars(props),
          table: table(
            [
              T('Property'),
              T('Kind'),
              T('Lived in'),
              T('Billed', '$'),
              T('Collected', '$', 'grn'),
              T('Not collected', '$', 'red'),
              T('Costs', '$'),
              T('Left', '$'),
            ],
            props.map((x) => {
              const l = v.live.filter((u) => u.b === x.id),
                c = sum(
                  v.costs.filter((y) => y.b === x.id),
                  (y) => y.amount,
                );
              return {
                go: `/properties/${x.id}`,
                c: [
                  x.name,
                  KIND[v.building(x.id).kind],
                  `${l.filter((u) => v.now.some((t) => t.u === u.id)).length} of ${l.length}`,
                  x.billed,
                  x.got,
                  x.left,
                  c,
                  cents(x.got - c),
                ],
              };
            }),
          ),
        },
      ],
    };
  },

  roll: (v) => {
    const rows = v.units
      .map((u) => {
        const l = v.bills.filter((b) => b.u === u.id),
          t = v.now.find((x) => x.u === u.id);
        if (!l.length && u.to) return null;
        const s = (f: (b: Books['bills'][number]) => number) => sum(l, f),
          left = s((b) => b.left),
          paid = s(got),
          due = l.filter((b) => b.left > 0).map((b) => b.due)[0] ?? '9999';
        return {
          go: `/home/${u.id}`,
          c: [
            u.label,
            v.building(u.b).name,
            SIZE[u.size],
            t?.name ?? (l.length ? v.tenant(l.at(-1)!.t).name : ''),
            s((b) => b.rent),
            s((b) => b.water),
            s((b) => b.power),
            s((b) => b.wifi),
            s((b) => b.service + b.extra),
            s((b) => b.total),
            paid,
            left,
            l.length ? state(v, left, due, paid) : t ? 'new' : 'empty',
          ] as Cell[],
        };
      })
      .filter((x) => x !== null);
    return {
      kpis: [
        { name: 'Homes', value: String(v.live.length), sub: `${v.now.length} lived in` },
        {
          name: 'Rent a month, if all are full',
          value: whole(sum(v.live, (u) => v.now.find((t) => t.u === u.id)?.rent ?? u.rent)),
        },
        { name: 'Billed', value: whole(sum(v.bills, (b) => b.total)) },
        { name: 'Collected', value: whole(sum(v.bills, got)), tone: 'grn' },
      ],
      cards: [
        {
          title: 'Every home',
          wide: true,
          table: table(
            [
              T('Home'),
              T('Property'),
              T('Kind of home'),
              T('Tenant'),
              T('Rent', '$'),
              T('Water', '$'),
              T('Electricity', '$'),
              T('Wi-Fi', '$'),
              T('Other', '$'),
              T('Billed', '$'),
              T('Paid', '$', 'grn'),
              T('To pay', '$', 'red'),
              T('Status', 's'),
            ],
            rows,
          ),
        },
      ],
    };
  },

  owe: (v) => {
    const age = (o: { due: string }) => {
        const d = days(o.due, v.k.today);
        return d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4;
      },
      names = ['Not due yet', '1 to 30 days', '31 to 60 days', '61 to 90 days', 'Over 90 days'],
      part = (l: Books['owe'], i: number) =>
        sum(
          l.filter((o) => age(o) === i),
          (o) => o.left,
        );
    const people = [...by(v.owe, (o) => o.t)]
      .map(([t, l]) => ({ t: v.tenant(t), l, all: sum(l, (o) => o.left) }))
      .sort(
        (a, b) =>
          sum(
            b.l.filter((o) => age(o)),
            (o) => o.left,
          ) -
            sum(
              a.l.filter((o) => age(o)),
              (o) => o.left,
            ) || b.all - a.all,
      );
    const late = v.owe.filter((o) => age(o)),
      at = (b: string, isLate: boolean) =>
        sum(
          v.owe.filter((o) => v.unit(v.tenant(o.t).u).b === b && !!age(o) === isLate),
          (o) => o.left,
        );
    return {
      kpis: [
        {
          name: 'To collect',
          value: whole(sum(v.owe, (o) => o.left)),
          sub: `${people.length} ${people.length === 1 ? 'tenant' : 'tenants'}`,
        },
        {
          name: 'Late',
          value: whole(sum(late, (o) => o.left)),
          sub: `${new Set(late.map((o) => o.t)).size} tenants`,
          tone: late.length ? 'red' : 'ink',
        },
        { name: 'Late over 30 days', value: whole(part(v.owe, 2) + part(v.owe, 3) + part(v.owe, 4)), tone: 'red' },
        {
          name: 'Moved out and still owe',
          value: whole(
            sum(
              v.owe.filter((o) => v.tenant(o.t).to),
              (o) => o.left,
            ),
          ),
        },
      ],
      cards: [
        {
          title: 'How old the money is',
          chart: {
            type: 'bars',
            as: '$',
            labels: names,
            series: [{ name: 'To collect', tone: 'red', values: names.map((_, i) => part(v.owe, i)) }],
          },
          table: table(
            [T('Age'), T('To collect', '$')],
            names.map((n, i) => ({ c: [n, part(v.owe, i)] })),
          ),
        },
        {
          title: 'By property',
          chart: {
            type: 'rows',
            as: '$',
            labels: v.buildings.map((b) => b.name),
            series: [
              { name: 'Late', tone: 'red', values: v.buildings.map((b) => at(b.id, true)) },
              { name: 'Not due yet', tone: 'ny', values: v.buildings.map((b) => at(b.id, false)) },
            ],
          },
          table: table(
            [T('Property'), T('Late', '$', 'red'), T('Not due yet', '$')],
            v.buildings.map((b) => ({ go: `/properties/${b.id}`, c: [b.name, at(b.id, true), at(b.id, false)] })),
          ),
        },
        {
          title: 'Who owes',
          wide: true,
          ids: people.filter((p) => !p.t.to).map((p) => p.t.id),
          table: table(
            [
              T('Home'),
              T('Tenant'),
              T('Property'),
              T('Phone'),
              ...names.map((n) => T(n, '$')),
              T('All', '$', 'red'),
              T('Oldest', 'd'),
            ],
            people.map((p) => ({
              go: `/home/${p.t.u}`,
              c: [
                v.unit(p.t.u).label,
                p.t.name,
                v.building(v.unit(p.t.u).b).name,
                p.t.phone,
                ...names.map((_, i) => part(p.l, i)),
                p.all,
                p.l[0].due,
              ],
            })),
          ),
        },
      ],
    };
  },

  homes: (v) => {
    const share = v.months.map((m) => pct(livedIn(v, m).length, existed(v, m).length)),
      empty = v.live.filter((u) => !v.now.some((t) => t.u === u.id));
    const lost = v.months
      .filter((m) => m <= v.k.today.slice(0, 7))
      .map((m) => {
        const full = new Set(livedIn(v, m).map((u) => u.id));
        return sum(
          existed(v, m).filter((u) => !full.has(u.id)),
          (u) => u.rent,
        );
      });
    const since = (u: Books['units'][number]) =>
        v.tenants
          .filter((t) => t.u === u.id && t.to)
          .map((t) => t.to!)
          .sort()
          .at(-1) ?? u.from,
      stay = v.tenants.map((t) => days(t.from, t.to ?? v.k.today) / 30.4).filter((d) => d > 0);
    const sizes = (Object.keys(SIZE) as Size[]).filter((z) => v.live.some((u) => u.size === z)),
      full = (z: Size) => v.live.filter((u) => u.size === z && !empty.includes(u)).length,
      free = (z: Size) => empty.filter((u) => u.size === z).length;
    return {
      kpis: [
        {
          name: 'Lived in',
          value: `${pct(v.live.length - empty.length, v.live.length)}%`,
          sub: `${v.live.length - empty.length} of ${v.live.length} homes`,
          tone: 'grn',
        },
        {
          name: 'Empty now',
          value: String(empty.length),
          sub: empty.length ? `${whole(sum(empty, (u) => u.rent))} rent a month` : 'Every home is taken',
        },
        {
          name: 'Rent missed',
          value: whole(lost.reduce((a, b) => a + b, 0)),
          sub: 'From empty homes in these months',
          tone: 'red',
        },
        {
          name: 'People stay',
          value: stay.length ? `${Math.round(stay.reduce((a, b) => a + b, 0) / stay.length)} months` : '0',
          sub: 'On average',
        },
      ],
      cards: [
        {
          title: 'Homes lived in',
          chart: {
            type: 'line',
            as: '%',
            labels: v.months,
            series: [{ name: 'Lived in', tone: 'grn', values: share }],
          },
          table: table(
            [T('Month'), T('Homes', 'n'), T('Lived in', 'n'), T('Share', '%')],
            v.months.map((m, i) => ({ c: [monFull(m), existed(v, m).length, livedIn(v, m).length, share[i]] })),
            false,
          ),
        },
        {
          title: 'By kind of home',
          chart: {
            type: 'rows',
            as: 'n',
            labels: sizes.map((z) => SIZE[z]),
            series: [
              { name: 'Lived in', tone: 'grn', values: sizes.map(full) },
              { name: 'Empty', tone: 'mut', values: sizes.map(free) },
            ],
          },
          table: table(
            [T('Kind of home'), T('Lived in', 'n'), T('Empty', 'n')],
            sizes.map((z) => ({ c: [SIZE[z], full(z), free(z)] })),
            false,
          ),
        },
        {
          title: 'Empty homes',
          wide: true,
          table: table(
            [T('Home'), T('Property'), T('Kind of home'), T('Rent', '$'), T('Empty since', 'd'), T('Days empty', 'n')],
            empty.map((u) => ({
              go: `/home/${u.id}`,
              c: [
                u.label,
                v.building(u.b).name,
                SIZE[u.size],
                u.rent,
                since(u),
                Math.max(0, days(since(u), v.k.today)),
              ],
            })),
          ),
        },
      ],
    };
  },

  use: (v) => {
    const at = (m: string, k: 'wu' | 'pu') =>
        sum(
          v.bills.filter((b) => b.m === m),
          (b) => b[k],
        ),
      odd = unusual(v),
      paid = (k: 'water' | 'power') =>
        sum(
          v.costs.filter((c) => c.kind === k),
          (c) => c.amount,
        );
    const chart = (name: string, k: 'wu' | 'pu', tone: Tone): Chart => ({
      type: 'bars',
      as: 'n',
      labels: v.months,
      series: [{ name, tone, values: v.months.map((m) => at(m, k)) }],
    });
    const one = (k: 'wu' | 'pu', money: 'water' | 'power', unit: string) =>
      table(
        [T('Month'), T(unit, 'n'), T('Billed', '$')],
        v.months.map((m) => ({
          c: [
            monFull(m),
            at(m, k),
            sum(
              v.bills.filter((b) => b.m === m),
              (b) => b[money],
            ),
          ],
        })),
      );
    const w = sum(v.bills, (b) => b.water),
      e = sum(v.bills, (b) => b.power);
    return {
      kpis: [
        {
          name: 'Water used',
          value: `${shown(
            sum(v.bills, (b) => b.wu),
            'n',
          )} units`,
          sub: `KSh ${whole(w)} billed`,
        },
        {
          name: 'Electricity used',
          value: `${shown(
            sum(v.bills, (b) => b.pu),
            'n',
          )} units`,
          sub: `KSh ${whole(e)} billed`,
        },
        { name: 'You paid the suppliers', value: whole(paid('water') + paid('power')), sub: 'From your costs' },
        {
          name: 'Homes using more than usual',
          value: String(new Set(odd.map((o) => o.u)).size),
          sub: `In ${monFull(v.f.to)}`,
          tone: odd.length ? 'red' : 'ink',
        },
      ],
      cards: [
        { title: 'Water, units', chart: chart('Water', 'wu', 'blue'), table: one('wu', 'water', 'Units') },
        { title: 'Electricity, units', chart: chart('Electricity', 'pu', 'lamp'), table: one('pu', 'power', 'Units') },
        {
          title: 'More than usual',
          note: 'Compared with the same tenant in the months before. Often a leak, or a number typed wrong.',
          wide: true,
          table: table(
            [T('Home'), T('Property'), T('Meter'), T('Now', 'n'), T('Usual', 'n'), T('More', '%', 'red')],
            odd.map((o) => ({
              go: `/home/${o.u}`,
              c: [v.unit(o.u).label, v.building(v.unit(o.u).b).name, o.kind, o.now, o.usual, o.more],
            })),
            false,
          ),
        },
        {
          title: 'Billed and paid',
          note: 'What tenants were billed for water and electricity, next to what you paid the suppliers.',
          wide: true,
          chart: {
            type: 'rows',
            as: '$',
            labels: ['Water billed', 'Water paid', 'Electricity billed', 'Electricity paid'],
            series: [{ name: 'KSh', tone: 'ink', values: [w, paid('water'), e, paid('power')] }],
          },
          table: table(
            [T('What'), T('Billed to tenants', '$'), T('Paid to suppliers', '$'), T('Difference', '$')],
            [
              { c: ['Water', w, paid('water'), cents(w - paid('water'))] },
              { c: ['Electricity', e, paid('power'), cents(e - paid('power'))] },
            ],
          ),
        },
        {
          title: 'Each home',
          wide: true,
          table: table(
            [
              T('Home'),
              T('Property'),
              T('Kind of home'),
              T('Water units', 'n'),
              T('Water', '$'),
              T('Electricity units', 'n'),
              T('Electricity', '$'),
            ],
            v.units
              .map((u) => ({ u, l: v.bills.filter((b) => b.u === u.id) }))
              .filter((x) => x.l.length)
              .map(({ u, l }) => ({
                go: `/home/${u.id}`,
                c: [
                  u.label,
                  v.building(u.b).name,
                  SIZE[u.size],
                  sum(l, (b) => b.wu),
                  sum(l, (b) => b.water),
                  sum(l, (b) => b.pu),
                  sum(l, (b) => b.power),
                ],
              })),
          ),
        },
      ],
    };
  },

  pay: (v) => {
    const l = v.pays.filter((p) => p.how !== 'deposit'),
      all = sum(l, (p) => p.amount),
      ways = [...by(l, (p) => p.how)]
        .map(([k, x]) => ({ k, n: x.length, a: sum(x, (p) => p.amount) }))
        .sort((a, b) => b.a - a.a),
      tones: Tone[] = ['grn', 'ink', 'blue', 'lamp', 'teal', 'mut'];
    const week = ['1 to 5', '6 to 10', '11 to 15', '16 to 20', '21 to 25', '26 to 31'],
      slot = (p: { on: string }) => Math.min(5, Math.floor((Number(p.on.slice(8, 10)) - 1) / 5)),
      ahead = v.now.filter((t) => t.balance < 0);
    return {
      kpis: [
        { name: 'Received', value: whole(all), sub: `${l.length} payments`, tone: 'grn' },
        { name: 'One payment, on average', value: whole(l.length ? Math.round(all / l.length) : 0) },
        {
          name: 'Paid ahead',
          value: whole(sum(ahead, (t) => -t.balance)),
          sub: `${ahead.length} ${ahead.length === 1 ? 'tenant' : 'tenants'}`,
        },
        {
          name: 'Most used',
          value: ways[0] ? HOW[ways[0].k] : 'None',
          sub: ways[0] ? `${pct(ways[0].a, all)}% of the money` : '',
        },
      ],
      cards: [
        {
          title: 'Received each month',
          chart: {
            type: 'bars',
            as: '$',
            labels: v.months,
            series: [
              {
                name: 'Received',
                tone: 'grn',
                values: v.months.map((m) =>
                  sum(
                    l.filter((p) => p.on.startsWith(m)),
                    (p) => p.amount,
                  ),
                ),
              },
            ],
          },
          table: table(
            [T('Month'), T('Payments', 'n'), T('Received', '$', 'grn')],
            v.months.map((m) => {
              const x = l.filter((p) => p.on.startsWith(m));
              return { c: [monFull(m), x.length, sum(x, (p) => p.amount)] };
            }),
          ),
        },
        {
          title: 'How people pay',
          chart: {
            type: 'donut',
            as: '$',
            labels: ways.map((w) => HOW[w.k]),
            series: ways.map((w, i) => ({ name: HOW[w.k], tone: tones[i], values: [w.a] })),
          },
          table: table(
            [T('How'), T('Payments', 'n'), T('Received', '$'), T('Share', '%')],
            ways.map((w) => ({ c: [HOW[w.k], w.n, w.a, pct(w.a, all)] })),
          ),
        },
        {
          title: 'When in the month money comes',
          wide: true,
          chart: {
            type: 'bars',
            as: '$',
            labels: week,
            series: [
              {
                name: 'Received',
                tone: 'grn',
                values: week.map((_, i) =>
                  sum(
                    l.filter((p) => slot(p) === i),
                    (p) => p.amount,
                  ),
                ),
              },
            ],
          },
          table: table(
            [T('Days'), T('Received', '$')],
            week.map((w, i) => ({
              c: [
                w,
                sum(
                  l.filter((p) => slot(p) === i),
                  (p) => p.amount,
                ),
              ],
            })),
          ),
        },
        {
          title: 'Every payment',
          wide: true,
          table: table(
            [
              T('Receipt'),
              T('Date', 'd'),
              T('Home'),
              T('Tenant'),
              T('Property'),
              T('How'),
              T('Code'),
              T('Amount', '$', 'grn'),
            ],
            v.pays.toReversed().map((p) => {
              const t = v.tenant(p.t),
                u = v.unit(t.u);
              return {
                go: `/receipts/${p.id}`,
                c: [
                  'RCT-' + String(p.no).padStart(4, '0'),
                  p.on,
                  u.label,
                  t.name,
                  v.building(u.b).name,
                  HOW[p.how],
                  p.ref,
                  p.amount,
                ],
              };
            }),
          ),
        },
      ],
    };
  },

  cost: (v) => {
    const all = sum(v.costs, (c) => c.amount),
      kinds = [...by(v.costs, (c) => c.kind)]
        .map(([k, l]) => ({ k: COST[k as keyof typeof COST], a: sum(l, (c) => c.amount), n: l.length }))
        .sort((a, b) => b.a - a.a),
      taken = sum(v.bills, got);
    return {
      kpis: [
        { name: 'Spent', value: whole(all), sub: `${v.costs.length} ${v.costs.length === 1 ? 'cost' : 'costs'}` },
        { name: 'Of what you collected', value: `${pct(all, taken)}%`, sub: `${whole(taken)} collected` },
        { name: 'Biggest', value: kinds[0]?.k ?? 'None', sub: kinds[0] ? whole(kinds[0].a) : '' },
        {
          name: 'For each home',
          value: whole(v.live.length ? Math.round(all / v.live.length) : 0),
          sub: 'In these months',
        },
      ],
      cards: [
        {
          title: 'What it was for',
          chart: {
            type: 'rows',
            as: '$',
            labels: kinds.map((k) => k.k),
            series: [{ name: 'Spent', tone: 'ink', values: kinds.map((k) => k.a) }],
          },
          table: table(
            [T('For what'), T('Times', 'n'), T('Spent', '$'), T('Share', '%')],
            kinds.map((k) => ({ c: [k.k, k.n, k.a, pct(k.a, all)] })),
          ),
        },
        {
          title: 'Each month',
          chart: {
            type: 'bars',
            as: '$',
            labels: v.months,
            series: [
              {
                name: 'Spent',
                tone: 'ink',
                values: v.months.map((m) =>
                  sum(
                    v.costs.filter((c) => c.on.startsWith(m)),
                    (c) => c.amount,
                  ),
                ),
              },
            ],
          },
          table: table(
            [T('Month'), T('Spent', '$')],
            v.months.map((m) => ({
              c: [
                monFull(m),
                sum(
                  v.costs.filter((c) => c.on.startsWith(m)),
                  (c) => c.amount,
                ),
              ],
            })),
          ),
        },
        {
          title: 'Every cost',
          wide: true,
          table: table(
            [T('Date', 'd'), T('For what'), T('Note'), T('Property'), T('Amount', '$')],
            v.costs
              .toReversed()
              .map((c) => ({ go: `cost:${c.id}`, c: [c.on, COST[c.kind], c.note, v.building(c.b).name, c.amount] })),
          ),
        },
      ],
    };
  },

  tenants: (v) => {
    const rows = v.now
      .map((t) => {
        const l = v.bills.filter((b) => b.t === t.id),
          done = l.filter((b) => b.settled),
          wait = done.map((b) => days(b.due, b.settled!)),
          over = l.filter((b) => (b.settled ? b.settled > b.due : b.due < v.k.today)).length,
          closed = l.filter((b) => b.settled || b.due < v.k.today).length;
        return {
          t,
          closed,
          onTime: closed ? pct(closed - over, closed) : null,
          wait: wait.length ? Math.round(wait.reduce((a, b) => a + b, 0) / wait.length) : null,
        };
      })
      .sort((a, b) => (a.onTime ?? 101) - (b.onTime ?? 101) || b.t.balance - a.t.balance);
    const known = rows.filter((r) => r.onTime != null),
      band = [
        ['Always on time', known.filter((r) => r.onTime === 100).length, 'grn'],
        ['Mostly on time', known.filter((r) => r.onTime! >= 50 && r.onTime! < 100).length, 'lamp'],
        ['Mostly late', known.filter((r) => r.onTime! < 50).length, 'red'],
      ] as [string, number, Tone][];
    return {
      kpis: [
        { name: 'Tenants now', value: String(v.now.length) },
        {
          name: 'Always on time',
          value: String(band[0][1]),
          sub: `of ${known.length} with bills in these months`,
          tone: 'grn',
        },
        {
          name: 'Moved in',
          value: String(v.tenants.filter((t) => t.from.slice(0, 7) >= v.f.from && t.from.slice(0, 7) <= v.f.to).length),
          sub: 'In these months',
        },
        {
          name: 'Moved out',
          value: String(
            v.tenants.filter((t) => t.to && t.to.slice(0, 7) >= v.f.from && t.to.slice(0, 7) <= v.f.to).length,
          ),
          sub: 'In these months',
        },
      ],
      cards: [
        {
          title: 'Who pays on time',
          chart: {
            type: 'donut',
            as: 'n',
            labels: band.map((b) => b[0]),
            series: band.map(([name, n, tone]) => ({ name, tone, values: [n] })),
          },
          table: table(
            [T('Group'), T('Tenants', 'n')],
            band.map((b) => ({ c: [b[0], b[1]] })),
            false,
          ),
        },
        {
          title: 'Every tenant',
          note: 'Days: how long after the due date the bill was paid in full, on average. A minus means before.',
          wide: true,
          table: table(
            [
              T('Tenant'),
              T('Home'),
              T('Property'),
              T('Phone'),
              T('Since', 'd'),
              T('Rent', '$'),
              T('On time', '%'),
              T('Days', 'n'),
              T('Owes', '$', 'red'),
            ],
            rows.map(({ t, onTime, wait }) => ({
              go: `/home/${t.u}`,
              c: [
                t.name,
                v.unit(t.u).label,
                v.building(v.unit(t.u).b).name,
                t.phone,
                t.from,
                t.rent,
                onTime,
                wait,
                Math.max(0, t.balance),
              ],
            })),
          ),
        },
      ],
    };
  },

  repairs: (v) => {
    const l = v.issues.filter(
        (i) => i.state !== 'done' || (i.on.slice(0, 7) >= v.f.from && i.on.slice(0, 7) <= v.f.to),
      ),
      open = l.filter((i) => i.state !== 'done'),
      done = l.filter((i) => i.done),
      took = done.map((i) => days(i.on, i.done!)),
      kinds = [...by(l, (i) => i.kind)].map(([k, x]) => ({
        k: ISSUE[k as keyof typeof ISSUE],
        open: x.filter((i) => i.state !== 'done').length,
        done: x.filter((i) => i.state === 'done').length,
      }));
    return {
      kpis: [
        {
          name: 'Open',
          value: String(open.length),
          sub: `${open.filter((i) => i.state === 'sent').length} not seen yet`,
          tone: open.length ? 'red' : 'ink',
        },
        { name: 'Fixed', value: String(done.length), tone: 'grn' },
        {
          name: 'Days to fix',
          value: took.length ? String(Math.round(took.reduce((a, b) => a + b, 0) / took.length)) : '0',
          sub: 'On average',
        },
        {
          name: 'Spent on repairs',
          value: whole(
            sum(
              v.costs.filter((c) => c.kind === 'repair'),
              (c) => c.amount,
            ),
          ),
          sub: 'From your costs',
        },
      ],
      cards: [
        {
          title: 'What breaks',
          chart: {
            type: 'rows',
            as: 'n',
            labels: kinds.map((k) => k.k),
            series: [
              { name: 'Fixed', tone: 'grn', values: kinds.map((k) => k.done) },
              { name: 'Open', tone: 'ny', values: kinds.map((k) => k.open) },
            ],
          },
          table: table(
            [T('What'), T('Open', 'n'), T('Fixed', 'n')],
            kinds.map((k) => ({ c: [k.k, k.open, k.done] })),
            false,
          ),
        },
        {
          title: 'Every report',
          wide: true,
          table: table(
            [T('Date', 'd'), T('Home'), T('Property'), T('What'), T('Report'), T('State'), T('Fixed', 'd')],
            l.toReversed().map((i) => ({
              go: '/issues',
              c: [
                i.on,
                v.unit(i.u).label,
                v.building(i.b).name,
                ISSUE[i.kind],
                i.body,
                { sent: 'New', seen: 'Seen', done: 'Fixed' }[i.state],
                i.done,
              ],
            })),
            false,
          ),
        },
      ],
    };
  },

  deposits: (v) => {
    const held = v.now.filter((t) => t.deposit > 0),
      none = v.now.filter((t) => !t.deposit),
      props = v.buildings.map((b) => ({
        b,
        a: sum(
          held.filter((t) => v.unit(t.u).b === b.id),
          (t) => t.deposit,
        ),
      }));
    return {
      kpis: [
        { name: 'You hold', value: whole(sum(held, (t) => t.deposit)), sub: 'This belongs to your tenants' },
        { name: 'Tenants with a deposit', value: String(held.length), sub: `${none.length} without` },
        {
          name: 'Would go to unpaid bills',
          value: whole(sum(held, (t) => Math.min(t.deposit, Math.max(0, t.balance)))),
          sub: 'If everyone left today',
        },
      ],
      cards: [
        {
          title: 'By property',
          chart: {
            type: 'rows',
            as: '$',
            labels: props.map((p) => p.b.name),
            series: [{ name: 'Held', tone: 'ink', values: props.map((p) => p.a) }],
          },
          table: table(
            [T('Property'), T('Held', '$')],
            props.map((p) => ({ c: [p.b.name, p.a] })),
          ),
        },
        {
          title: 'Every deposit',
          wide: true,
          table: table(
            [T('Tenant'), T('Home'), T('Property'), T('Since', 'd'), T('Deposit', '$'), T('Owes', '$', 'red')],
            v.now.map((t) => ({
              go: `/home/${t.u}`,
              c: [t.name, v.unit(t.u).label, v.building(v.unit(t.u).b).name, t.from, t.deposit, Math.max(0, t.balance)],
            })),
          ),
        },
      ],
    };
  },

  tax: (v) => {
    // Monthly rental income tax in Kenya: 7.5% of the rent received, for homes, with 288,000 to 15 million a year
    const rent = (m: string) =>
        sum(
          v.bills.filter((b) => b.m === m),
          (b) => (b.total > 0 ? (b.rent * got(b)) / b.total : 0),
        ),
      rows = v.months.map((m) => ({ c: [monFull(m), rent(m), cents(rent(m) * 0.075)] as Cell[] })),
      all = sum(rows, (r) => Number(r.c[1]));
    return {
      kpis: [
        { name: 'Rent received', value: whole(all), sub: 'Without water, electricity and other charges' },
        { name: 'Tax at 7.5%', value: whole(all * 0.075), sub: 'A guide, not advice' },
      ],
      cards: [
        {
          title: 'Rental income tax, month by month',
          note: 'Residential rent between 288,000 and 15 million shillings a year is usually taxed at 7.5% of the rent received, paid to KRA by the 20th of the next month. Please check with KRA or your accountant.',
          wide: true,
          chart: {
            type: 'bars',
            as: '$',
            labels: v.months,
            series: [{ name: 'Tax', tone: 'ink', values: v.months.map((m) => cents(rent(m) * 0.075)) }],
          },
          table: table([T('Month'), T('Rent received', '$'), T('Tax at 7.5%', '$')], rows),
        },
      ],
    };
  },
};
export const report = (name: ReportName, v: View) => MAKE[name](v);

// ───────────── make your own chart ─────────────
type Fact = { m: string; b: string; u: string; t: string; how?: string; cost?: string; n: number };
export const MEASURES = {
  got: ['Money collected', '$', 'grn'],
  billed: ['Money billed', '$', 'ink'],
  left: ['Money not collected', '$', 'red'],
  received: ['Payments received', '$', 'grn'],
  costs: ['Costs', '$', 'ink'],
  rent: ['Rent billed', '$', 'ink'],
  water: ['Water billed', '$', 'blue'],
  wu: ['Water used, units', 'n', 'blue'],
  power: ['Electricity billed', '$', 'lamp'],
  pu: ['Electricity used, units', 'n', 'lamp'],
  wifi: ['Wi-Fi billed', '$', 'teal'],
  repairs: ['Repairs reported', 'n', 'red'],
} as const;
export const GROUPS = {
  month: 'Month',
  property: 'Property',
  kind: 'Kind of property',
  size: 'Kind of home',
  home: 'Home',
  tenant: 'Tenant',
  how: 'How it was paid',
  cost: 'What it was for',
} as const;
export type Spec = { of: keyof typeof MEASURES; by: keyof typeof GROUPS; as: 'bars' | 'rows' | 'line' | 'donut' };
export const groupsFor = (of: Spec['of']) =>
  (Object.keys(GROUPS) as Spec['by'][]).filter((g) =>
    of === 'costs' ? ['month', 'property', 'kind', 'cost'].includes(g) : g === 'how' ? of === 'received' : g !== 'cost',
  );
const MIX: Tone[] = ['grn', 'ink', 'blue', 'lamp', 'teal', 'red', 'ny', 'mut'];
export function explore(v: View, spec: Spec): Card {
  const [name, as, tone] = MEASURES[spec.of] ?? MEASURES.got,
    g = groupsFor(spec.of).includes(spec.by) ? spec.by : 'month';
  const facts: Fact[] =
    spec.of === 'received'
      ? v.pays
          .filter((p) => p.how !== 'deposit')
          .map((p) => ({
            m: p.on.slice(0, 7),
            t: p.t,
            u: v.tenant(p.t).u,
            b: v.unit(v.tenant(p.t).u).b,
            how: p.how,
            n: p.amount,
          }))
      : spec.of === 'costs'
        ? v.costs.map((c) => ({ m: c.on.slice(0, 7), t: '', u: c.u ?? '', b: c.b, cost: c.kind, n: c.amount }))
        : spec.of === 'repairs'
          ? v.issues
              .filter((i) => i.on.slice(0, 7) >= v.f.from && i.on.slice(0, 7) <= v.f.to)
              .map((i) => ({ m: i.on.slice(0, 7), t: '', u: i.u, b: i.b, n: 1 }))
          : v.bills.map((b) => {
              const k = spec.of as 'billed';
              return {
                m: b.m,
                t: b.t,
                u: b.u,
                b: v.unit(b.u).b,
                n: spec.of === 'got' ? got(b) : k === 'billed' ? b.total : Number(b[k as 'left']),
              };
            });
  const key = (f: Fact): string =>
    g === 'month'
      ? f.m
      : g === 'property'
        ? f.b
        : g === 'kind'
          ? v.building(f.b).kind
          : g === 'size'
            ? v.unit(f.u).size
            : g === 'home'
              ? f.u
              : g === 'tenant'
                ? f.t
                : g === 'how'
                  ? f.how!
                  : f.cost!;
  const label = (x: string) =>
    g === 'month'
      ? monFull(x)
      : g === 'property'
        ? v.building(x).name
        : g === 'kind'
          ? KIND[x as Kind]
          : g === 'size'
            ? SIZE[x as Size]
            : g === 'home'
              ? `${v.unit(x).label}, ${v.building(v.unit(x).b).name}`
              : g === 'tenant'
                ? (v.tenant(x)?.name ?? 'Nobody')
                : g === 'how'
                  ? HOW[x]
                  : COST[x as keyof typeof COST];
  const m = by(facts, key);
  let l = (g === 'month' ? v.months : [...m.keys()]).map((x) => ({
    x,
    name: label(x),
    n: sum(m.get(x) ?? [], (f) => f.n),
  }));
  if (g !== 'month') l = l.filter((r) => r.n).sort((a, b) => b.n - a.n);
  const all = sum(l, (r) => r.n),
    few = spec.as === 'donut' ? 7 : g === 'month' ? 60 : 12,
    top =
      l.length > few
        ? [...l.slice(0, few - 1), { x: '', name: 'All others', n: sum(l.slice(few - 1), (r) => r.n) }]
        : l;
  return {
    title: `${name} by ${GROUPS[g].toLowerCase()}`,
    chart:
      spec.as === 'donut'
        ? {
            type: 'donut',
            as,
            labels: top.map((r) => r.name),
            series: top.map((r, i) => ({ name: r.name, tone: MIX[i % MIX.length], values: [r.n] })),
          }
        : {
            type: spec.as === 'line' && g !== 'month' ? 'bars' : spec.as,
            as,
            labels: g === 'month' ? top.map((r) => r.x) : top.map((r) => r.name),
            series: [{ name, tone, values: top.map((r) => r.n) }],
          },
    table: {
      cols: [T(GROUPS[g]), T(name, as), T('Share', '%')],
      rows: l.map((r) => ({
        c: [r.name, r.n, pct(r.n, all)],
        go: g === 'home' ? `/home/${r.x}` : g === 'property' ? `/properties/${r.x}` : undefined,
      })),
      foot: l.length > 1 ? ['All', all, ''] : undefined,
    },
  };
}
