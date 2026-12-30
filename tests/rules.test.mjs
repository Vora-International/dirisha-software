// The rules of the database, tried by real signed-in people and by attackers. Needs `npm run stack` running.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
const URL_ = 'http://localhost:3099',
  b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (c) => {
  const h = b({ alg: 'HS256', typ: 'JWT' }) + '.' + b(c);
  return h + '.' + createHmac('sha256', 'a-secret-only-for-tests-on-this-computer').update(h).digest('base64url');
};
const anon = jwt({ role: 'anon' }),
  service = jwt({ role: 'service_role' });
const as = (id) =>
  createClient(URL_, anon, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${id ? jwt({ sub: id, role: 'authenticated' }) : anon}` } },
  });
const run = (path, q) => fetch(URL_ + path, { method: 'POST', body: q }).then((r) => r.json());
const sql = (q) => run('/test/sql', q);
const good = async (p) => {
  const { data, error } = await p;
  assert.equal(error, null, error?.message);
  return data;
};
const bad = async (p, words) => {
  const { data, error } = await p;
  assert.ok(error || (Array.isArray(data) && !data.length), 'should have been refused, got ' + JSON.stringify(data));
  if (words) assert.match(error?.message ?? '', words);
};
const ID = { peter: randomUUID(), rival: randomUUID(), care: randomUUID(), manager: randomUUID(), fresh: randomUUID() };
let peter, rival, care, manager, nobody, acc, bld, units, tens, racc;
const J = '2026-12-01',
  N = '2026-11-01';

before(async () => {
  await run('/test/reset', '');
  await run(
    '/test/do',
    `insert into auth.users (id, email, email_confirmed_at, pass) values ${Object.entries(ID).map(([k, v]) => `('${v}','${k}@test.ke',${k === 'fresh' ? 'null' : 'now()'},'x')`)}`,
  );
  [peter, rival, care, manager, nobody] = [as(ID.peter), as(ID.rival), as(ID.care), as(ID.manager), as()];
  acc = await good(
    peter.rpc('create_account', { p_name: 'Jacaranda Homes', p_contact: 'Peter Njoroge', p_phone: '0712 345 678' }),
  );
  racc = await good(
    rival.rpc('create_account', { p_name: 'Rival Homes', p_contact: 'Rival One', p_phone: '0712 345 679' }),
  );
  bld = (
    await good(
      peter
        .from('buildings')
        .insert({ account_id: acc, name: 'Jacaranda Court', water_price: 150, power_price: 28, due_day: 5 })
        .select()
        .single(),
    )
  ).id;
  units = await good(
    peter
      .from('units')
      .insert(
        ['A1', 'A2', 'B1', 'B2'].map((label, sort) => ({
          account_id: acc,
          building_id: bld,
          label,
          sort,
          rent: 18500,
        })),
      )
      .select()
      .order('sort'),
  );
  tens = await good(
    peter
      .from('tenancies')
      .insert(
        units.slice(0, 3).map((u, i) => ({
          account_id: acc,
          unit_id: u.id,
          name: ['Mercy Achieng', 'Brian Otieno', 'Halima Noor'][i],
          phone: '0712000000',
          email: 'm@test.ke',
          rent: 18500,
          water_start: 470,
          power_start: 1800,
          start_date: '2026-11-01',
        })),
      )
      .select(),
  );
});

test('an unconfirmed person cannot open an account', () =>
  bad(
    as(ID.fresh).rpc('create_account', { p_name: 'Fresh', p_contact: 'Fresh One', p_phone: '0712345678' }),
    /confirm/,
  ));
test('invitations: only the invited person can accept, once', async () => {
  await good(
    peter.from('invites').insert([
      { account_id: acc, email: 'care@test.ke', role: 'caretaker' },
      { account_id: acc, email: 'manager@test.ke', role: 'manager' },
    ]),
  );
  const [i] = await good(care.rpc('my_invites'));
  assert.equal(i.account, 'Jacaranda Homes');
  await bad(rival.rpc('accept_invite', { p_invite: i.id, p_name: 'Rival One' }), /no longer open/);
  await good(care.rpc('accept_invite', { p_invite: i.id, p_name: 'Joseph Care' }));
  await bad(care.rpc('accept_invite', { p_invite: i.id, p_name: 'Joseph Care' }), /no longer open/);
  await good(
    manager.rpc('accept_invite', { p_invite: (await good(manager.rpc('my_invites')))[0].id, p_name: 'Ann Manager' }),
  );
  await bad(peter.from('invites').insert({ account_id: acc, email: 'x@test.ke', role: 'owner' }));
});
test('in the first month a reading cannot be below the number they moved in with', async () => {
  const [t] = await good(
    peter.from('tenancies').select('unit_id, water_start').not('water_start', 'is', null).limit(1),
  );
  const [r] = await good(
    care.rpc('save_readings', {
      p_building: bld,
      p_period: N,
      p_rows: [{ unit_id: t.unit_id, kind: 'water', value: Number(t.water_start) - 1 }],
    }),
  );
  assert.equal(r.ok, false);
  assert.match(r.error, /lower than the last number/);
});
test('a bill waits for its readings', async () => {
  const r = await good(peter.rpc('make_bills', { p_building: bld, p_period: N }));
  assert.deepEqual(
    r.map((x) => x.result),
    Array(3).fill('no water reading'),
  );
});
test('the caretaker enters readings; each wrong one is named and the rest are kept', async () => {
  const rows = units.slice(0, 3).flatMap((u) => [
    { unit_id: u.id, kind: 'water', value: 476 },
    { unit_id: u.id, kind: 'power', value: 1894 },
  ]);
  assert.ok((await good(care.rpc('save_readings', { p_building: bld, p_period: N, p_rows: rows }))).every((x) => x.ok));
  const r = await good(
    care.rpc('save_readings', {
      p_building: bld,
      p_period: J,
      p_rows: [
        { unit_id: units[0].id, kind: 'water', value: 482 },
        { unit_id: units[0].id, kind: 'power', value: 1700 },
        { unit_id: units[1].id, kind: 'water', value: 'abc' },
        { unit_id: randomUUID(), kind: 'water', value: 5 },
        { unit_id: units[1].id, kind: 'gas', value: 5 },
        { unit_id: units[1].id, kind: 'water', value: -1 },
      ],
    }),
  );
  assert.deepEqual(
    r.map((x) => x.ok),
    [true, false, false, false, false, false],
  );
  assert.match(r[1].error, /lower than the last number \(1894\)/);
  await good(
    care.rpc('save_readings', {
      p_building: bld,
      p_period: J,
      p_rows: [{ unit_id: units[0].id, kind: 'power', value: 1936 }],
    }),
  );
});
test('bills add up, and running it twice bills once', async () => {
  const r = await good(manager.rpc('make_bills', { p_building: bld, p_period: N }));
  assert.deepEqual(
    r.map((x) => x.result),
    ['made', 'made', 'made'],
  );
  assert.ok(
    (await good(manager.rpc('make_bills', { p_building: bld, p_period: N }))).every((x) => x.result === 'already'),
  );
  await good(peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[0].id] }));
  const [nov, dec] = await good(peter.from('bills').select().eq('tenancy_id', tens[0].id).order('period'));
  assert.deepEqual([nov.water_from, nov.water_units, nov.water, nov.power, nov.total], [470, 6, 900, 2632, 22032]);
  assert.deepEqual(
    [dec.water_from, dec.water_to, dec.water, dec.power_units, dec.power, dec.total, dec.brought],
    [476, 482, 900, 42, 1176, 20576, 22032],
  );
  assert.deepEqual(
    (await sql(`select number from public.bills order by number`)).map((x) => x.number),
    [1, 2, 3, 4],
  );
});
test('ten taps at once still make one bill per home', async () => {
  await good(
    care.rpc('save_readings', {
      p_building: bld,
      p_period: J,
      p_rows: [
        { unit_id: units[1].id, kind: 'water', value: 480 },
        { unit_id: units[1].id, kind: 'power', value: 1900 },
      ],
    }),
  );
  await Promise.all(
    Array.from({ length: 10 }, () => peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[1].id] })),
  );
  assert.equal((await good(peter.from('bills').select('id').eq('tenancy_id', tens[1].id).eq('period', J))).length, 1);
});
test('a reading that is billed is locked', async () =>
  assert.match(
    (
      await good(
        peter.rpc('save_readings', {
          p_building: bld,
          p_period: J,
          p_rows: [{ unit_id: units[0].id, kind: 'water', value: 490 }],
        }),
      )
    )[0].error,
    /already billed/,
  ));
test('payments: receipt numbers, balance, double taps, repeated codes', async () => {
  const pay = (x) =>
    peter.rpc('add_payment', {
      p_tenancy: tens[0].id,
      p_amount: 22032,
      p_paid_on: '2026-12-02',
      p_method: 'mpesa',
      p_reference: 'tlk 1234abc',
      p_note: '',
      p_key: randomUUID(),
      ...x,
    });
  const key = randomUUID(),
    [one, two] = await Promise.all([pay({ p_key: key }), pay({ p_key: key })]);
  assert.equal(one.error ?? two.error, null);
  assert.equal(one.data, two.data);
  const p = await good(peter.from('payments').select().eq('id', one.data).single());
  assert.deepEqual([p.reference, p.number, p.balance_after], ['TLK1234ABC', 1, 20576]);
  await bad(pay({}), /already recorded/);
  await bad(pay({ p_amount: 0, p_reference: '' }), /amount/);
  await bad(pay({ p_amount: -5, p_reference: '' }), /amount/);
  await bad(pay({ p_paid_on: '2099-01-01', p_reference: '' }), /date/);
  const v = await good(peter.rpc('month_view', { p_building: bld, p_period: J }));
  assert.deepEqual(
    v.map((x) => x.state),
    ['due', 'due', 'open', 'empty'],
  );
  await good(pay({ p_amount: 10000, p_reference: 'TWO' }));
  assert.equal((await good(peter.rpc('month_view', { p_building: bld, p_period: J })))[0].state, 'part');
  await good(pay({ p_amount: 10576, p_reference: 'THREE' }));
  assert.deepEqual((await good(peter.rpc('month_view', { p_building: bld, p_period: J })))[0].state, 'paid');
  assert.equal((await good(peter.rpc('month_view', { p_building: bld, p_period: N })))[0].state, 'paid');
});
test('nothing in the books can be edited or deleted by hand, not even by the owner', async () => {
  for (const t of ['bills', 'payments', 'readings', 'events']) {
    await bad(peter.from(t).delete().eq('account_id', acc).select(), /permission denied/);
    await bad(peter.from(t).insert({ account_id: acc }).select(), /permission denied/);
  }
  await bad(peter.from('bills').update({ rent: 1 }).eq('account_id', acc).select(), /permission denied/);
  await bad(peter.from('payments').update({ amount: 1 }).eq('account_id', acc).select(), /permission denied/);
  await bad(peter.from('accounts').update({ next_bill: 1 }).eq('id', acc).select(), /permission denied/);
  await bad(peter.from('tenancies').update({ opening: -99999 }).eq('id', tens[0].id).select(), /permission denied/);
});
test('cancelling keeps the paper and needs a reason; the month can be billed again', async () => {
  const [nov, dec] = await good(peter.from('bills').select().eq('tenancy_id', tens[1].id).order('period'));
  await bad(peter.rpc('cancel_bill', { p_bill: dec.id, p_why: '' }), /why/);
  await bad(peter.rpc('cancel_bill', { p_bill: nov.id, p_why: 'wrong price' }), /later bill/);
  await good(peter.rpc('cancel_bill', { p_bill: dec.id, p_why: 'wrong price' }));
  await bad(peter.rpc('cancel_bill', { p_bill: dec.id, p_why: 'again' }), /already cancelled/);
  await good(peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[1].id] }));
  assert.equal((await good(peter.from('bills').select('id').eq('tenancy_id', tens[1].id).eq('period', J))).length, 2);
});
test('another landlord sees nothing and changes nothing', async () => {
  for (const t of [
    'accounts',
    'members',
    'buildings',
    'units',
    'tenancies',
    'readings',
    'bills',
    'payments',
    'invites',
    'events',
  ]) {
    const rows = await good(rival.from(t).select());
    assert.ok(
      rows.every((r) => (r.account_id ?? r.id) === racc),
      t + ' leaks',
    );
  }
  await bad(rival.from('units').update({ rent: 1 }).eq('id', units[0].id).select());
  await bad(rival.from('buildings').insert({ account_id: acc, name: 'Fake' }).select(), /row-level security/);
  await bad(
    rival.from('units').insert({ account_id: racc, building_id: bld, label: 'X', rent: 1 }).select(),
    /foreign key/,
  );
  await bad(
    rival
      .from('tenancies')
      .insert({ account_id: racc, unit_id: units[3].id, name: 'Thief', rent: 1, start_date: '2026-12-01' })
      .select(),
    /foreign key/,
  );
  const [bill] = await sql('select id, token from public.bills limit 1'),
    [pay] = await sql('select id from public.payments limit 1');
  for (const [f, a] of [
    ['make_bills', { p_building: bld, p_period: J }],
    ['save_readings', { p_building: bld, p_period: J, p_rows: [] }],
    ['cancel_bill', { p_bill: bill.id, p_why: 'because' }],
    ['cancel_payment', { p_payment: pay.id, p_why: 'because' }],
    ['mark_sent', { p_kind: 'bill', p_id: bill.id, p_to: 'x' }],
    ['forget_tenant', { p_tenancy: tens[0].id }],
    ['close_account', { p_account: acc, p_name: 'Jacaranda Homes' }],
    [
      'add_payment',
      {
        p_tenancy: tens[0].id,
        p_amount: 5,
        p_paid_on: J,
        p_method: 'cash',
        p_reference: '',
        p_note: '',
        p_key: randomUUID(),
      },
    ],
  ])
    await bad(rival.rpc(f, a), /do not have access/);
  assert.equal((await good(rival.rpc('balances', { p_account: acc }))).length, 0);
  assert.ok(
    (await good(rival.rpc('month_totals', { p_account: acc, p_building: null, p_from: N, p_to: J }))).every(
      (m) => m.billed === 0 && m.received === 0,
    ),
  );
});
test('a stranger without a login gets nothing but the one paper they hold the link to', async () => {
  for (const t of [
    'accounts',
    'members',
    'buildings',
    'units',
    'tenancies',
    'readings',
    'bills',
    'payments',
    'invites',
    'events',
  ])
    await bad(nobody.from(t).select(), /permission denied/);
  for (const f of ['my_invites', 'make_bills', 'allow', 'create_account']) assert.ok((await nobody.rpc(f)).error, f);
  const [{ token }] = await sql(`select token from public.bills where void_at is null and period='${J}' limit 1`),
    p = await good(nobody.rpc('open_paper', { p_token: token }));
  assert.equal(p.kind, 'bill');
  assert.doesNotMatch(
    JSON.stringify(p),
    new RegExp([acc, bld, tens[0].id, units[0].id, '0712000000', 'm@test.ke'].join('|')),
  );
  assert.equal(await good(nobody.rpc('open_paper', { p_token: randomUUID() })), null);
});
test('a caretaker reads meters and sees the month, and no more', async () => {
  assert.equal((await good(care.rpc('month_view', { p_building: bld, p_period: J }))).length, 4);
  await bad(care.rpc('make_bills', { p_building: bld, p_period: J }), /access/);
  await bad(
    care.rpc('add_payment', {
      p_tenancy: tens[0].id,
      p_amount: 5,
      p_paid_on: J,
      p_method: 'cash',
      p_reference: '',
      p_note: '',
      p_key: randomUUID(),
    }),
    /access/,
  );
  await bad(care.from('units').update({ rent: 1 }).eq('id', units[0].id).select());
  await bad(care.from('members').update({ role: 'owner' }).eq('user_id', ID.care).select());
  await bad(care.from('invites').select());
  await bad(care.from('events').select());
});
test('a manager cannot make themselves owner, and the last owner cannot leave', async () => {
  await bad(manager.from('members').update({ role: 'owner' }).eq('user_id', ID.manager).select());
  await bad(manager.rpc('close_account', { p_account: acc, p_name: 'Jacaranda Homes' }), /access/);
  await bad(peter.from('members').delete().eq('user_id', ID.peter).select(), /at least one owner/);
  await bad(peter.from('members').update({ role: 'caretaker' }).eq('user_id', ID.peter).select(), /at least one owner/);
});
test('one home, one tenant at a time; moving out and the next moving in', async () => {
  const add = (o) =>
    peter
      .from('tenancies')
      .insert({
        account_id: acc,
        unit_id: units[2].id,
        name: 'Next Person',
        rent: 19000,
        start_date: '2026-12-15',
        water_start: 500,
        power_start: 1950,
        ...o,
      })
      .select()
      .single();
  await bad(add(), /Another tenant/);
  await bad(peter.from('units').update({ archived_at: '2026-12-01' }).eq('id', units[2].id).select(), /still lives/);
  await good(peter.from('tenancies').update({ end_date: '2026-12-10' }).eq('id', tens[2].id));
  await bad(add({ start_date: '2026-12-05' }), /Another tenant/);
  const t = await good(add());
  await good(
    peter.rpc('save_readings', {
      p_building: bld,
      p_period: J,
      p_rows: [
        { unit_id: units[2].id, kind: 'water', value: 503 },
        { unit_id: units[2].id, kind: 'power', value: 1960 },
      ],
    }),
  );
  await good(peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[2].id] }));
  const x = await good(peter.from('bills').select().eq('tenancy_id', t.id).single());
  assert.deepEqual([x.water_from, x.water_units, x.water, x.power, x.brought], [500, 3, 450, 280, 0]);
  await bad(peter.from('tenancies').update({ end_date: null }).eq('id', tens[2].id).select());
});
test('a changed meter counts both meters', async () => {
  const t = await good(
    peter
      .from('tenancies')
      .insert({
        account_id: acc,
        unit_id: units[3].id,
        name: 'Meter Person',
        rent: 0,
        water_start: 90,
        power_start: 10,
        start_date: J,
      })
      .select()
      .single(),
  );
  await good(
    peter.rpc('save_readings', {
      p_building: bld,
      p_period: J,
      p_rows: [
        { unit_id: units[3].id, kind: 'water', value: 4, old_end: 95, new_start: 0 },
        { unit_id: units[3].id, kind: 'power', value: 10 },
      ],
    }),
  );
  await good(peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[3].id] }));
  assert.equal((await good(peter.from('bills').select('water_units').eq('tenancy_id', t.id).single())).water_units, 9);
});
test('a former tenant can be forgotten and the sums stay', async () => {
  await bad(peter.rpc('forget_tenant', { p_tenancy: tens[0].id }), /still lives/);
  await bad(manager.rpc('forget_tenant', { p_tenancy: tens[2].id }), /access/);
  await good(peter.rpc('forget_tenant', { p_tenancy: tens[2].id }));
  const r = await sql(`select name, phone, email from public.tenancies where id='${tens[2].id}'`);
  assert.deepEqual(r[0], { name: 'Former tenant', phone: '', email: '' });
  assert.equal(
    (
      await sql(
        `select count(*)::int n from public.bills where tenancy_id='${tens[2].id}' and tenant_name='Former tenant' and total > 0`,
      )
    )[0].n,
    1,
  );
});
test('the history names the person and never the private details', async () => {
  const e = await good(peter.from('events').select());
  assert.ok(
    e.some((x) => x.who === 'Joseph Care' && /reading added/.test(x.what)) &&
      e.some((x) => /^cancelled: wrong price/.test(x.what)),
  );
  assert.doesNotMatch(JSON.stringify(e.map((x) => [x.what, x.about])), /Mercy|0712|m@test/);
});
test('guessing is slowed down, and only the server can ask', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } }),
    r = [];
  for (let i = 0; i < 4; i++) r.push(await good(s.rpc('allow', { p_key: 'k', p_max: 3, p_seconds: 60 })));
  assert.deepEqual(r, [true, true, true, false]);
  await bad(peter.rpc('allow', { p_key: 'k', p_max: 3, p_seconds: 60 }), /permission denied/);
});
test('closing the account removes everything of that account and nothing of others', async () => {
  await bad(peter.rpc('close_account', { p_account: acc, p_name: 'wrong' }), /does not match/);
  await good(peter.rpc('close_account', { p_account: acc, p_name: 'Jacaranda Homes' }));
  for (const t of ['members', 'buildings', 'units', 'tenancies', 'readings', 'bills', 'payments', 'invites', 'events'])
    assert.equal((await sql(`select count(*)::int n from public.${t} where account_id='${acc}'`))[0].n, 0, t);
  assert.equal((await good(rival.from('accounts').select())).length, 1);
});
