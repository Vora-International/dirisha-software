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
const ID = {
  peter: randomUUID(),
  rival: randomUUID(),
  care: randomUUID(),
  manager: randomUUID(),
  fresh: randomUUID(),
  mercy: randomUUID(),
  brian: randomUUID(),
};
let peter, rival, care, manager, mercy, brian, nobody, acc, bld, units, tens, racc;
const J = '2026-12-01',
  N = '2026-11-01';

before(async () => {
  await run('/test/reset', '');
  await run(
    '/test/do',
    `insert into auth.users (id, email, email_confirmed_at, pass) values ${Object.entries(ID).map(([k, v]) => `('${v}','${k}@test.ke',${k === 'fresh' ? 'null' : 'now()'},'x')`)}`,
  );
  [peter, rival, care, manager, mercy, brian, nobody] = [
    as(ID.peter),
    as(ID.rival),
    as(ID.care),
    as(ID.manager),
    as(ID.mercy),
    as(ID.brian),
    as(),
  ];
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
          email: ['mercy@test.ke', 'brian@test.ke', ''][i],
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
  const state = async () => (await good(peter.rpc('homes_now', { p_account: acc }))).map((x) => x.state);
  assert.equal((await state())[3], 'empty');
  assert.equal(
    (await state())[0],
    (
      await sql(
        `select due_on < private.today() late from public.bills where tenancy_id='${tens[0].id}' and period='${J}'`,
      )
    )[0].late
      ? 'late'
      : 'due',
  );
  await good(pay({ p_amount: 10000, p_reference: 'TWO' }));
  const k = await good(peter.rpc('books', { p_account: acc, p_from: N, p_to: J })),
    mine = k.bills.filter((x) => x.t === tens[0].id);
  assert.deepEqual(
    mine.map((x) => [x.m, x.left]),
    [
      ['2026-11', 0],
      ['2026-12', 10576],
    ],
  );
  assert.equal(
    k.parts.filter((x) => x[0] === mine[1].id).reduce((a, x) => a + x[2], 0),
    10000,
  );
  await good(pay({ p_amount: 10576, p_reference: 'THREE' }));
  assert.equal((await state())[0], 'paid');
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
    'proofs',
    'issues',
    'moves',
    'files',
    'costs',
    'charts',
    'notices',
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
    ['homes_now', { p_account: acc }],
    ['books', { p_account: acc, p_from: N, p_to: J }],
    ['todo', { p_account: acc }],
    ['meters', { p_building: bld, p_period: J }],
    ['my_home', { p_tenancy: tens[0].id }],
    ['remind', { p_tenancies: [tens[0].id] }],
    ['add_file', { p_tenancy: tens[0].id, p_name: 'x', p_path: 'x', p_shared: false }],
    ['add_issue', { p_unit: units[0].id, p_kind: 'water', p_body: 'broken', p_file: null }],
    ['ask_move', { p_tenancy: tens[0].id, p_on: J, p_why: '' }],
    ['save_my_details', { p_tenancy: tens[0].id, p_phone: '', p_kin: '', p_show_phone: true }],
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
    'proofs',
    'issues',
    'moves',
    'files',
    'costs',
    'charts',
    'notices',
  ])
    await bad(nobody.from(t).select(), /permission denied/);
  for (const f of [
    'my_invites',
    'make_bills',
    'allow',
    'create_account',
    'who_am_i',
    'my_claims',
    'morning',
    'take_notices',
  ])
    assert.ok((await nobody.rpc(f)).error, f);
  const [{ token }] = await sql(`select token from public.bills where void_at is null and period='${J}' limit 1`),
    p = await good(nobody.rpc('open_paper', { p_token: token }));
  assert.equal(p.kind, 'bill');
  assert.doesNotMatch(
    JSON.stringify(p),
    new RegExp([acc, bld, tens[0].id, units[0].id, '0712000000', 'mercy@test.ke'].join('|')),
  );
  assert.equal(await good(nobody.rpc('open_paper', { p_token: randomUUID() })), null);
});
test('a caretaker reads meters and sees the month, and no more', async () => {
  const homes = await good(care.rpc('homes_now', { p_account: acc }));
  assert.equal(homes.length, 4);
  assert.doesNotMatch(JSON.stringify(homes), /"(rent|owed|late|total|deposit|email)":/);
  assert.ok((await good(care.rpc('meters', { p_building: bld, p_period: J }))).length === 8);
  for (const x of ['bills', 'payments', 'tenancies', 'units', 'costs', 'proofs', 'files'])
    assert.equal((await good(care.from(x).select())).length, 0, x);
  await bad(care.rpc('books', { p_account: acc, p_from: N, p_to: J }), /access/);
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

// ───────────── tenants with their own login ─────────────
test('a tenant opens only the home their landlord wrote their address for', async () => {
  const c = await good(mercy.rpc('my_claims'));
  assert.deepEqual(
    c.map((x) => x.label),
    ['A1'],
  );
  await bad(rival.rpc('claim_home', { p_tenancy: tens[0].id }), /not open for you/);
  await bad(brian.rpc('claim_home', { p_tenancy: tens[0].id }), /not open for you/);
  await good(mercy.rpc('claim_home', { p_tenancy: tens[0].id }));
  await good(brian.rpc('claim_home', { p_tenancy: tens[1].id }));
  const h = await good(mercy.rpc('my_home', { p_tenancy: tens[0].id }));
  assert.deepEqual([h.label, h.owed, h.bills.length, h.payments.length], ['A1', 0, 2, 3]);
  await bad(brian.rpc('my_home', { p_tenancy: tens[0].id }), /access/);
  assert.equal((await good(mercy.rpc('who_am_i'))).homes[0].label, 'A1');
});
test('a tenant cannot reach the tables or anything a landlord does', async () => {
  for (const x of [
    'accounts',
    'members',
    'buildings',
    'units',
    'tenancies',
    'readings',
    'bills',
    'payments',
    'proofs',
    'issues',
    'moves',
    'files',
    'costs',
    'charts',
    'events',
  ])
    assert.equal((await good(mercy.from(x).select())).length, 0, x);
  await bad(
    mercy.rpc('add_payment', {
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
  await bad(mercy.rpc('homes_now', { p_account: acc }), /access/);
  await bad(mercy.rpc('remind', { p_tenancies: [tens[1].id] }), /access/);
  await bad(mercy.from('tenancies').update({ rent: 1 }).eq('id', tens[0].id).select());
  await bad(mercy.rpc('morning'), /permission denied/);
  await bad(mercy.rpc('take_notices'), /permission denied/);
});
test('proof of payment: waits, is confirmed once, becomes a receipt', async () => {
  const [{ d }] = await sql('select private.today() d');
  const send = (o) =>
    brian.rpc('send_proof', {
      p_tenancy: tens[1].id,
      p_amount: 5000,
      p_paid_on: d,
      p_method: 'mpesa',
      p_reference: 'PRF1234567',
      p_message: 'PRF1234567 Confirmed',
      p_file: null,
      p_months: 0,
      p_key: randomUUID(),
      ...o,
    });
  const key = randomUUID(),
    [a, b2] = await Promise.all([send({ p_key: key }), send({ p_key: key })]);
  assert.equal(a.data, b2.data, a.error?.message ?? b2.error?.message);
  await bad(send(), /already sent/);
  await bad(send({ p_tenancy: tens[0].id }), /access/);
  await bad(brian.rpc('answer_proof', { p_proof: a.data, p_yes: true, p_amount: null, p_why: '' }), /access/);
  await bad(care.rpc('answer_proof', { p_proof: a.data, p_yes: true, p_amount: null, p_why: '' }), /access/);
  const before = (await good(brian.rpc('my_home', { p_tenancy: tens[1].id }))).owed;
  const [x, y] = await Promise.all(
    [1, 2].map(() => peter.rpc('answer_proof', { p_proof: a.data, p_yes: true, p_amount: null, p_why: '' })),
  );
  assert.equal([x, y].filter((z) => !z.error).length, 1);
  assert.equal((await good(brian.rpc('my_home', { p_tenancy: tens[1].id }))).owed, before - 5000);
  await bad(send(), /already sent/);
  const no = await good(send({ p_reference: 'NOPE123456' }));
  await bad(peter.rpc('answer_proof', { p_proof: no, p_yes: false, p_amount: null, p_why: '' }), /why/);
  await good(
    peter.rpc('answer_proof', { p_proof: no, p_yes: false, p_amount: null, p_why: 'It went to another till' }),
  );
  assert.equal((await good(brian.rpc('my_home', { p_tenancy: tens[1].id }))).proofs[0].why, 'It went to another till');
});
test('repairs: the tenant sends, the caretaker confirms and fixes, the tenant hears it', async () => {
  const id = await good(
    mercy.rpc('add_issue', {
      p_unit: units[0].id,
      p_kind: 'water',
      p_body: 'Kitchen tap drips all night',
      p_file: `${racc}/home/x/y.jpg`,
    }),
  );
  assert.equal((await good(care.from('issues').select()))[0].file, null);
  await bad(
    mercy.rpc('add_issue', { p_unit: units[1].id, p_kind: 'water', p_body: 'Not my home', p_file: null }),
    /access/,
  );
  await bad(mercy.rpc('set_issue', { p_issue: id, p_state: 'done', p_note: '' }), /access/);
  await good(care.rpc('set_issue', { p_issue: id, p_state: 'seen', p_note: '' }));
  await good(care.rpc('set_issue', { p_issue: id, p_state: 'done', p_note: 'New washer' }));
  await bad(care.rpc('set_issue', { p_issue: id, p_state: 'seen', p_note: '' }), /already changed/);
  const n = await good(mercy.from('notices').select().eq('kind', 'issue').order('at'));
  assert.match(n[1].title, /^Fixed: Kitchen tap/);
  assert.ok((await good(brian.from('notices').select())).every((x) => x.user_id === ID.brian));
});
test('files: only the people they are for', async () => {
  const put = (who, path) =>
    who.storage.from('files').upload(path, Buffer.from([0xff, 0xd8, 0xff, 0]), { contentType: 'image/jpeg' });
  const get = (who, path) => who.storage.from('files').download(path);
  const priv = `${acc}/private/${tens[0].id}/a.jpg`,
    shared = `${acc}/t/${tens[0].id}/b.jpg`,
    home = `${acc}/home/${tens[0].id}/c.jpg`;
  for (const p of [priv, shared]) assert.equal((await put(peter, p)).error, null);
  assert.equal((await put(mercy, home)).error, null);
  for (const [who, p] of [
    [mercy, priv],
    [brian, shared],
    [rival, shared],
    [care, priv],
    [care, shared],
    [nobody, shared],
    [brian, home],
  ])
    assert.ok((await get(who, p)).error, p);
  for (const [who, p] of [
    [mercy, shared],
    [peter, home],
    [care, home],
    [mercy, home],
  ])
    assert.equal((await get(who, p)).error, null, p);
  for (const [who, p] of [
    [mercy, `${acc}/private/${tens[0].id}/z.jpg`],
    [mercy, `${acc}/t/${tens[1].id}/z.jpg`],
    [rival, `${acc}/home/x/z.jpg`],
    [mercy, `${racc}/t/${tens[0].id}/z.jpg`],
  ])
    assert.ok((await put(who, p)).error, p);
  await good(peter.rpc('add_file', { p_tenancy: tens[0].id, p_name: 'Contract', p_path: shared, p_shared: true }));
  await good(peter.rpc('add_file', { p_tenancy: tens[0].id, p_name: 'Copy of ID', p_path: priv, p_shared: false }));
  await bad(
    peter.rpc('add_file', {
      p_tenancy: tens[0].id,
      p_name: 'Trick',
      p_path: `${racc}/private/x/z.jpg`,
      p_shared: false,
    }),
    /not found/,
  );
  assert.deepEqual(
    (await good(mercy.rpc('my_home', { p_tenancy: tens[0].id }))).files.map((f) => f.name),
    ['Contract'],
  );
});
test('Wi-Fi goes on the bill of those who have it, home types and costs count', async () => {
  await good(peter.from('buildings').update({ wifi_price: 1500, kind: 'flats' }).eq('id', bld));
  await good(peter.from('units').update({ size: '3br' }).eq('id', units[1].id));
  await bad(peter.from('units').update({ size: 'castle' }).eq('id', units[1].id).select(), /check constraint/);
  await good(peter.from('tenancies').update({ wifi: true }).eq('id', tens[1].id));
  const [last] = await good(
    peter
      .from('bills')
      .select()
      .eq('tenancy_id', tens[1].id)
      .is('void_at', null)
      .order('period', { ascending: false })
      .limit(1),
  );
  await good(peter.rpc('cancel_bill', { p_bill: last.id, p_why: 'Wi-Fi was missing' }));
  await good(peter.rpc('make_bills', { p_building: bld, p_period: J, p_units: [units[1].id] }));
  const [again] = await good(
    peter
      .from('bills')
      .select()
      .eq('tenancy_id', tens[1].id)
      .is('void_at', null)
      .order('period', { ascending: false })
      .limit(1),
  );
  assert.deepEqual([again.wifi, again.total], [1500, last.total + 1500]);
  await good(
    peter
      .from('costs')
      .insert({ account_id: acc, building_id: bld, kind: 'repair', note: 'Tank', amount: 6200, spent_on: J }),
  );
  await bad(
    rival.from('costs').insert({ account_id: acc, building_id: bld, kind: 'repair', amount: 1, spent_on: J }).select(),
    /row-level/,
  );
  await bad(
    care.from('costs').insert({ account_id: acc, building_id: bld, kind: 'repair', amount: 1, spent_on: J }).select(),
    /row-level/,
  );
  await bad(peter.from('costs').delete().eq('account_id', acc).select(), /permission denied/);
  assert.equal((await good(peter.rpc('books', { p_account: acc, p_from: J, p_to: J }))).costs[0].amount, 6200);
});
test('reminders: each stage once, never to someone who has paid, and no flood', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } });
  await run(
    '/test/do',
    `delete from private.told; delete from public.notices; update public.bills set due_on = private.today() where period = '${J}' and void_at is null`,
  );
  const n = await good(s.rpc('morning'));
  const owing = (await good(peter.rpc('homes_now', { p_account: acc }))).filter((x) => x.owed > 0 && x.billed === J);
  assert.equal(n, owing.length);
  assert.equal(await good(s.rpc('morning')), 0);
  assert.equal((await good(mercy.from('notices').select().eq('kind', 'reminder'))).length, 0);
  assert.equal((await good(brian.from('notices').select().eq('kind', 'reminder'))).length, 1);
  assert.equal(await good(peter.rpc('remind', { p_tenancies: [tens[1].id] })), 0);
  await run('/test/do', `delete from private.told where key like 'remind:%'`);
  assert.equal(await good(peter.rpc('remind', { p_tenancies: [tens[0].id, tens[1].id] })), 1);
});
test('notices are handed out once, also to two servers at the same time', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } });
  const [{ n }] = await sql('select count(*)::int n from public.notices where sent_at is null');
  const got = (await Promise.all([1, 2, 3].map(() => s.rpc('take_notices')))).flatMap((x) => x.data);
  assert.ok(n > 0);
  assert.equal(got.length, n);
  assert.equal(new Set(got.map((x) => x.id)).size, n);
});
test('a person can switch a kind of notice off, and only real push services are taken', async () => {
  await good(brian.from('prefs').upsert({ user_id: ID.brian, off: ['issue'], mail: false }));
  await bad(brian.from('prefs').upsert({ user_id: ID.mercy, off: [] }).select(), /row-level/);
  const id = await good(
    brian.rpc('add_issue', { p_unit: units[1].id, p_kind: 'door', p_body: 'Lock is stiff', p_file: null }),
  );
  const before = (await good(brian.from('notices').select())).length;
  await good(care.rpc('set_issue', { p_issue: id, p_state: 'seen', p_note: '' }));
  assert.equal((await good(brian.from('notices').select())).length, before);
  const keys = { p_p256dh: 'B'.repeat(87), p_auth: 'a'.repeat(22) };
  await good(brian.rpc('save_push', { p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ...keys }));
  for (const e of [
    'https://evil.example/x',
    'http://fcm.googleapis.com/x',
    'https://fcm.googleapis.com.evil.example/x',
    'https://169.254.169.254/fcm.googleapis.com/',
  ])
    await bad(brian.rpc('save_push', { p_endpoint: e, ...keys }), /check constraint/);
});
test('moving out: checked first, deposit adds up, the home is free', async () => {
  const [{ d }] = await sql('select private.today() d');
  const id = await good(brian.rpc('ask_move', { p_tenancy: tens[1].id, p_on: d, p_why: 'New job' }));
  await bad(brian.rpc('ask_move', { p_tenancy: tens[1].id, p_on: d, p_why: '' }), /already planned/);
  await bad(peter.rpc('settle_move', { p_move: id, p_ref: '' }), /Check the home first/);
  await bad(brian.rpc('check_move', { p_move: id, p_items: [], p_note: '' }), /access/);
  await good(peter.from('tenancies').update({ deposit: 90000 }).eq('id', tens[1].id));
  await good(care.rpc('check_move', { p_move: id, p_items: [{ what: 'Broken window', amount: 1500 }], p_note: '' }));
  assert.doesNotMatch(JSON.stringify((await good(care.rpc('todo', { p_account: acc }))).moves), /"held"/);
  const m = (await good(peter.rpc('todo', { p_account: acc }))).moves[0];
  assert.equal(m.damage, 1500);
  assert.equal(m.given, 90000 - 1500 - m.owed);
  await bad(brian.rpc('settle_move', { p_move: id, p_ref: '' }), /access/);
  await good(peter.rpc('settle_move', { p_move: id, p_ref: 'MPESA1' }));
  const h = await good(brian.rpc('my_home', { p_tenancy: tens[1].id }));
  assert.deepEqual([h.owed, h.ended, h.move.given], [0, d, m.given]);
  assert.equal((await good(peter.rpc('homes_now', { p_account: acc })))[1].state, 'empty');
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
  assert.doesNotMatch(JSON.stringify(e.map((x) => [x.what, x.about])), /Mercy|0712|mercy@test/);
});
test('guessing is slowed down, and only the server can ask', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } }),
    r = [];
  for (let i = 0; i < 4; i++) r.push(await good(s.rpc('allow', { p_key: 'k', p_max: 3, p_seconds: 60 })));
  assert.deepEqual(r, [true, true, true, false]);
  await bad(peter.rpc('allow', { p_key: 'k', p_max: 3, p_seconds: 60 }), /permission denied/);
});
test('M-Pesa money: only our server brings it in, only the owner connects, nobody reads the secret part', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } }),
    arrive = (token, code, more = {}) =>
      s.rpc('money_in', {
        p_token: token,
        p_number: '654321',
        p_code: code,
        p_amount: 500,
        p_on: null,
        p_ref: '',
        p_name: 'JOHN',
        p_phone: '',
        ...more,
      });
  await bad(peter.rpc('connect_till', { p_account: acc, p_number: '654321' }), /on a property first/);
  await good(peter.from('buildings').update({ pay_kind: 'paybill', pay_number: '654 321' }).eq('id', bld).select());
  for (const who of [rival, care, manager, mercy, nobody])
    await bad(who.rpc('connect_till', { p_account: acc, p_number: '654321' }), /access|permission/);
  const till = await good(peter.rpc('connect_till', { p_account: acc, p_number: '654321' }));
  for (const who of [peter, rival, nobody]) {
    await bad(who.from('tills').select('token'), /permission denied/);
    await bad(who.rpc('till_token', { p_till: till }), /permission denied/);
    await bad(who.rpc('till_live', { p_till: till }), /permission denied/);
    await bad(
      who.rpc('money_in', {
        p_token: till,
        p_number: '654321',
        p_code: 'FAKE000001',
        p_amount: 1,
        p_on: null,
        p_ref: 'A1',
        p_name: '',
        p_phone: '',
      }),
      /permission denied/,
    );
  }
  const token = await good(s.rpc('till_token', { p_till: till }));
  assert.equal(await good(arrive(till, 'WRONG00001')), 'unknown', 'the id is not the token');
  // ten times at once, counted once
  const same = await Promise.all(Array.from({ length: 10 }, () => arrive(token, 'SAME000001')));
  assert.deepEqual(same.map((x) => x.data).sort(), [...Array(9).fill('again'), 'open']);
  const [a] = await good(peter.from('arrivals').select('id, amount'));
  for (const who of [rival, care, mercy, nobody]) await bad(who.from('arrivals').select());
  await bad(peter.from('arrivals').update({ amount: 9 }).eq('id', a.id).select(), /permission denied/);
  await bad(
    peter
      .from('arrivals')
      .insert({ account_id: acc, number: '1', code: 'MADEUP0001', amount: 9, paid_on: '2026-12-01' }),
    /permission denied/,
  );
  const home = (await good(peter.from('tenancies').select('id').is('end_date', null).limit(1)))[0].id;
  for (const who of [rival, care, mercy, nobody])
    await bad(who.rpc('place_arrival', { p_arrival: a.id, p_tenancy: home }), /access|permission/);
  // two managers press at the same moment: one payment
  const both = await Promise.all(
    [peter, manager].map((w) => w.rpc('place_arrival', { p_arrival: a.id, p_tenancy: home })),
  );
  assert.equal(both.filter((x) => !x.error).length, 1);
  assert.equal((await sql(`select count(*)::int n from public.payments where reference = 'SAME000001'`))[0].n, 1);
  // another landlord proves later that the number is theirs: the first one stops being live
  await good(s.rpc('till_live', { p_till: till }));
  await run('/test/do', `insert into public.tills (account_id, number) values ('${racc}', '654321')`);
  const theirs = (await sql(`select id from public.tills where account_id = '${racc}'`))[0].id;
  await good(s.rpc('till_live', { p_till: theirs }));
  assert.deepEqual((await sql('select count(*)::int n from public.tills where live_at is not null'))[0].n, 1);
  await bad(rival.rpc('drop_till', { p_till: till }), /access/);
  await good(peter.rpc('drop_till', { p_till: till }));
});
test('who may join: closed from the first name on, and only staff keeps the list', async () => {
  const s = createClient(URL_, service, { auth: { persistSession: false } }),
    may = (e) => good(s.rpc('may_join', { p_email: e }));
  assert.equal(await may('stranger@test.ke'), true, 'open while the list is empty');
  for (const who of [rival, care, mercy, nobody]) {
    await bad(who.rpc('guests'), /access|permission/);
    await bad(who.rpc('add_guest', { p_email: 'x@test.ke', p_name: '' }), /access|permission/);
    await bad(who.rpc('drop_guest', { p_email: 'x@test.ke' }), /access|permission/);
  }
  await bad(peter.rpc('may_join', { p_email: 'x@test.ke' }), /permission denied/);
  await good(peter.rpc('add_guest', { p_email: 'Guest@Test.ke', p_name: 'Guest' }));
  assert.deepEqual(await Promise.all(['stranger@test.ke', 'guest@test.ke', 'mercy@test.ke'].map(may)), [
    false,
    true,
    true,
  ]);
  await bad(
    brian.rpc('create_account', { p_name: 'Brian', p_contact: 'Brian', p_phone: '0712345678' }),
    /early access/,
  );
  await run('/test/do', `insert into private.staff values ('rival@test.ke')`);
  await bad(peter.rpc('guests'), /access/);
  assert.equal((await good(rival.rpc('guests'))).length, 1);
  await run('/test/do', 'truncate private.staff, private.guests');
});
test('texts: only the owner switches them on, only for bills, reminders and receipts, at most six a month', async () => {
  for (const who of [rival, care, manager, mercy, nobody])
    await bad(who.rpc('set_texts', { p_account: acc, p_on: true }), /access|permission/);
  await bad(peter.from('accounts').update({ texts: true }).eq('id', acc).select(), /permission denied/);
  await good(peter.rpc('set_texts', { p_account: acc, p_on: true }));
  const t = (await good(peter.from('tenancies').select('id').is('end_date', null).limit(1)))[0].id;
  await run('/test/do', `update public.tenancies set phone = '0712 345 678' where id = '${t}'`);
  for (let i = 0; i < 8; i++)
    await good(
      peter.rpc('add_payment', {
        p_tenancy: t,
        p_amount: 10,
        p_paid_on: '2026-12-01',
        p_method: 'cash',
        p_reference: '',
        p_note: '',
        p_key: randomUUID(),
      }),
    );
  assert.equal(
    (await sql(`select count(*)::int n from public.notices where tenancy_id = '${t}' and text_to is not null`))[0].n,
    6,
  );
});
test('two steps: a password alone reads nothing once they are on', async () => {
  await run(
    '/test/do',
    `insert into auth.mfa_factors (user_id, status, secret) values ('${ID.peter}', 'verified', 'x'), ('${ID.mercy}', 'unverified', 'x')`,
  );
  for (const t of ['accounts', 'buildings', 'tenancies', 'payments']) await bad(peter.from(t).select());
  await bad(peter.rpc('homes_now', { p_account: acc }), /access/);
  const whole = createClient(URL_, anon, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt({ sub: ID.peter, role: 'authenticated', aal: 'aal2' })}` } },
  });
  assert.equal((await good(whole.from('accounts').select())).length, 1);
  await run('/test/do', 'truncate auth.mfa_factors');
});
test('closing the account removes everything of that account and nothing of others', async () => {
  await bad(peter.rpc('close_account', { p_account: acc, p_name: 'wrong' }), /does not match/);
  await good(peter.rpc('close_account', { p_account: acc, p_name: 'Jacaranda Homes' }));
  for (const t of ['members', 'buildings', 'units', 'tenancies', 'readings', 'bills', 'payments', 'invites', 'events'])
    assert.equal((await sql(`select count(*)::int n from public.${t} where account_id='${acc}'`))[0].n, 0, t);
  assert.equal((await good(rival.from('accounts').select())).length, 1);
});
