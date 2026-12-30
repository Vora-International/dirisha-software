// The reports must agree with each other and with the books, whatever the filter. Uses made-up books of 5 properties
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => next(/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? s + '.ts' : s, c) });
const { view, report, REPORTS, explore, MEASURES, GROUPS, groupsFor, toSheet, split, sum } =
  await import('../src/lib/report.ts');
const { xlsx, csv } = await import('../src/lib/xlsx.ts');

const kinds = ['apartments', 'bungalows', 'mansions', 'flats', 'house'],
  sizes = ['1br', '3br', '2br', 'studio'],
  months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const k = {
  today: '2026-12-30',
  from: '2026-08-01',
  to: '2026-12-31',
  buildings: [],
  units: [],
  tenants: [],
  bills: [],
  parts: [],
  owe: [],
  pays: [],
  costs: [],
  issues: [],
};
kinds.forEach((kind, b) => {
  k.buildings.push({ id: 'b' + b, name: 'Property ' + b, kind, place: '' });
  for (let i = 0; i < (kind === 'house' ? 1 : 6); i++) {
    const u = `u${b}-${i}`,
      t = 't' + u;
    k.units.push({
      id: u,
      b: 'b' + b,
      label: String(i + 1),
      size: sizes[(b + i) % 4],
      rent: 10000 + i * 1000,
      from: '2026-01-01',
      to: null,
    });
    if (i === 5) continue; // one empty home in each property
    k.tenants.push({
      id: t,
      u,
      name: i ? 'Tenant ' + u : '=cmd|calc',
      phone: '',
      rent: 10000 + i * 1000,
      deposit: 10000,
      from: '2026-02-01',
      to: null,
      balance: 0,
    });
    months.forEach((m, j) => {
      const water = 750.35 + i * 10,
        total = Math.round((10000 + i * 1000 + water + 1176) * 100) / 100,
        left = j === 4 && i % 3 === 0 ? total : j === 4 && i % 3 === 1 ? 5000.55 : 0,
        id = `${t}-${m}`;
      k.bills.push({
        id,
        t,
        u,
        m,
        no: k.bills.length + 1,
        due: m + '-05',
        rent: 10000 + i * 1000,
        service: 0,
        water,
        wu: 5,
        power: 1176,
        pu: 42,
        wifi: 0,
        extra: 0,
        total,
        left,
        settled: left ? null : m + (i ? '-04' : '-09'),
      });
      if (left) k.owe.push({ t, due: m + '-05', m, left });
      if (total - left > 0)
        k.pays.push({
          id: 'p' + id,
          t,
          no: k.pays.length + 1,
          on: m + '-04',
          amount: Math.round((total - left) * 100) / 100,
          how: i % 2 ? 'cash' : 'mpesa',
          ref: '',
        });
    });
  }
  k.costs.push({ id: 'c' + b, b: 'b' + b, u: null, on: '2026-11-12', kind: 'repair', note: '', amount: 1000.5 });
});
const F = { b: '', kind: '', size: '', from: '2026-08', to: '2026-12' };
const col = (r, card, name) => {
  const t = r.cards.find((c) => c.title === card).table;
  return t.foot[t.cols.findIndex((c) => c.name === name)];
};
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.011, `${why}: ${a} is not ${b}`);

test('every report of every filter adds up to the same money', () => {
  for (const f of [
    F,
    { ...F, b: 'b0' },
    { ...F, kind: 'flats' },
    { ...F, size: '2br' },
    { ...F, from: '2026-12' },
    { ...F, b: 'b1', size: '3br', from: '2026-11' },
  ]) {
    const v = view(k, f),
      s = split(v),
      want = k.bills.filter((b) => v.units.some((u) => u.id === b.u) && b.m >= f.from);
    near(
      s.billed,
      sum(want, (b) => b.total),
      'billed',
    );
    near(s.got + s.late + s.not, s.billed, 'collected, late and not yet make the whole');
    const roll = report('roll', v);
    if (roll.cards[0].table.foot) {
      near(col(roll, 'Every home', 'Billed'), s.billed, 'rent roll billed');
      near(col(roll, 'Every home', 'Paid'), s.got, 'rent roll paid');
    }
    for (const by of ['month', 'property', 'size', 'home', 'tenant', 'kind'])
      near(
        sum(explore(v, { of: 'got', by, as: 'rows' }).table.rows, (r) => r.c[1]),
        s.got,
        'own chart by ' + by,
      );
    near(
      sum(explore(v, { of: 'received', by: 'how', as: 'donut' }).chart.series, (x) => x.values[0]),
      s.got,
      'payments by how',
    );
  }
});
test('filters show only what they say', () => {
  const v = view(k, { ...F, size: '3br' });
  assert.ok(v.units.length && v.units.every((u) => u.size === '3br'));
  assert.equal(v.costs.length, 0, 'a cost of the whole house belongs to no kind of home');
  assert.equal(view(k, { ...F, b: 'b2' }).buildings.length, 1);
});
test('late money is the same in "Who owes" and in the overview', () => {
  const v = view(k, F),
    r = report('owe', v);
  near(col(r, 'Who owes', 'All'), split(v).left, 'owed');
  assert.equal(r.cards.find((c) => c.ids).ids.length, new Set(k.owe.map((o) => o.t)).size);
});
test('empty homes and lost rent', () => {
  const r = report('homes', view(k, F));
  assert.equal(r.cards.find((c) => c.title === 'Empty homes').table.rows.length, 4);
  assert.equal(r.kpis[0].value, '84%');
});
test('nothing breaks without any books, and no number is missing', () => {
  const none = { ...k, units: [], tenants: [], bills: [], parts: [], owe: [], pays: [], costs: [], issues: [] };
  for (const b of [k, none])
    for (const name of Object.keys(REPORTS)) {
      const r = report(name, view(b, F));
      assert.doesNotMatch(JSON.stringify(r), /NaN|undefined|Infinity/, name);
      assert.ok(
        !JSON.stringify(r.cards.filter((c) => c.chart).map((c) => c.chart.series)).includes('null'),
        name + ' has a hole in a chart',
      );
    }
  for (const of of Object.keys(MEASURES))
    for (const by of groupsFor(of))
      for (const as of ['bars', 'rows', 'line', 'donut'])
        assert.ok(explore(view(k, F), { of, by, as }).title.includes(GROUPS[by].toLowerCase()));
});
test('Excel files: numbers stay numbers, names never become formulas', () => {
  const s = report('roll', view(k, F)).cards.map((c) => toSheet(c.title, c.table)),
    b = xlsx([...s, ...s]),
    text = new TextDecoder().decode(b);
  assert.equal(text.slice(0, 2), 'PK');
  assert.match(text, /<v>\d+(\.\d+)?<\/v>/);
  assert.match(text, /=cmd\|calc<\/t>/);
  assert.doesNotMatch(text, /<f>/);
  assert.match(text, /name="Every home 2"/);
  assert.match(csv(s[0]), /'=cmd\|calc/);
});
