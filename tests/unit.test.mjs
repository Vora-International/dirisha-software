// Sums, words, dates, M-Pesa messages and barcodes. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../src/lib/format.ts';
import { findTenant, readMessage } from '../src/lib/mpesa.ts';
import { code39 } from '../src/lib/code39.ts';
import { registerHooks } from 'node:module';
import { after, firstOn, floorName, labels } from '../src/lib/naming.ts';
registerHooks({ resolve: (s, c, next) => next(/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? s + '.ts' : s, c) });
const { fileName, statement } = await import('../src/lib/statement.ts');

test('money', () => {
  assert.equal(f.kes(20576), 'KSh 20,576');
  assert.equal(f.kes('1234.5'), 'KSh 1,234.50');
  assert.equal(f.kes(-300), '-KSh 300');
  assert.equal(f.kes(0), 'KSh 0');
});
test('amounts in words', () => {
  assert.equal(f.words(20576), 'Twenty thousand, five hundred and seventy-six shillings');
  assert.match(f.words(1), /^One shilling/);
  assert.match(f.words(1000000), /^One million shillings/);
  assert.match(f.words(18500.5), /fifty cents/i);
});
test('months step over the new year, bad ones fall back to today', () => {
  assert.equal(f.step('2026-12', 1), '2027-01');
  assert.equal(f.step('2027-01', -1), '2026-12');
  assert.equal(f.step('2026-12', -11), '2026-01');
  for (const x of ['2026-13', 'x', '', null, "2026-12' or 1=1"]) assert.equal(f.month(x), f.today().slice(0, 7));
});
test('phone numbers for WhatsApp', () => {
  for (const x of ['0712 345 678', '+254712345678', '254712345678', '712345678']) assert.equal(f.wa(x), '254712345678');
});
test('messages about money received', () => {
  const m = readMessage(
    'TLK4H7X2QP Confirmed. You have received Ksh18,500.00 from GRACE WANJIKU 0712345678 on 5/12/26 at 8:24 AM. New M-PESA balance is Ksh90,000.00.',
  );
  assert.deepEqual(m, {
    code: 'TLK4H7X2QP',
    amount: 18500,
    date: '2026-12-05',
    name: 'GRACE WANJIKU',
    phone: '0712345678',
    method: 'mpesa',
  });
  assert.equal(readMessage('Hello, I will pay on Friday'), null);
  assert.equal(readMessage(''), null);
  assert.equal(readMessage('x'.repeat(5000)), null);
});
test('a payment finds its tenant, and never guesses between two', () => {
  const list = [
    { tenant: 'Grace Wanjiku', phone: '0712 345 678' },
    { tenant: 'Grace Wanjiku Njeri', phone: '' },
    { tenant: 'Brian Otieno', phone: '0722000000' },
  ];
  assert.equal(findTenant(list, { name: null, phone: '254712345678' }), list[0]);
  assert.equal(findTenant(list, { name: 'GRACE WANJIKU', phone: null }), null);
  assert.equal(findTenant(list, { name: 'BRIAN OCHIENG OTIENO', phone: '0722***000' }), list[2]);
  assert.equal(findTenant(list, { name: 'BRIAN', phone: null }), null);
});
test('barcodes have a start, a stop and even width', () => {
  const c = code39('RCT-0001');
  assert.ok(c.width > 100 && c.bars.every(([x, w]) => x >= 0 && w > 0 && x + w <= c.width));
  assert.equal(c.bars.length, 10 * 5);
});

test('the greeting goes by the clock in Nairobi', () => {
  const at = (x) => f.hello(new Date(x));
  assert.equal(at('2026-12-30T04:00:00Z'), 'Good morning');
  assert.equal(at('2026-12-30T09:00:00Z'), 'Good afternoon');
  assert.equal(at('2026-12-30T14:00:00Z'), 'Good evening');
  assert.equal(at('2026-12-31T21:30:00Z'), 'Happy New Year');
  assert.equal(at('2026-12-31T20:30:00Z'), 'Good evening');
  assert.equal(f.daysSince('2026-12-05', '2026-12-31'), 26);
});
test('house numbers: by letter, by floor, or any way of their own', () => {
  assert.deepEqual(labels('letters', 2, 3), ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']);
  assert.deepEqual(labels('numbers', 2, 2), ['101', '102', '201', '202']);
  assert.deepEqual(labels('letters', 1, 3), ['1', '2', '3']);
  assert.deepEqual(labels('own', 3, 2), ['G1', 'G2', '101', '102', '201', '202']);
  assert.deepEqual(labels('own', 3, 2, ['G01', '1A']), ['G01', 'G02', '1A', '1B', '2A', '2B']);
  assert.deepEqual(labels('own', 2, 2, ['BLK A-01']), ['BLK A-01', 'BLK A-02', 'BLK B-01', 'BLK B-02']);
  assert.deepEqual(labels('own', 2, 3, ['Rm 1']), ['Rm 1', 'Rm 2', 'Rm 3', 'Rm 4', 'Rm 5', 'Rm 6']);
  assert.equal(after('Kilimo', 1), 'Kilimo 2');
  assert.equal(firstOn(12, ['A01'], 4), 'M01');
  assert.deepEqual([0, 1, 2, 3, 11, 21].map(floorName), [
    'Ground floor',
    '1st floor',
    '2nd floor',
    '3rd floor',
    '11th floor',
    '21st floor',
  ]);
});
test('the report of one tenant covers the oldest month first and adds up', () => {
  const bill = (period, total, void_at = null) => ({
      period,
      rent: total,
      water: 0,
      power: 0,
      wifi: 0,
      service: 0,
      extra: 0,
      total,
      void_at,
    }),
    pay = (paid_on, amount, void_at = null) => ({ paid_on, amount, created_at: paid_on, void_at }),
    t = { name: 'Mercy', phone: '', opening: 500, damages: 0, refunded: 0, start_date: '2026-01-01', end_date: null };
  const s = statement({
    ...t,
    bills: [bill('2026-12-01', 1000), bill('2026-11-01', 1000), bill('2026-11-01', 9999, 'x')],
    payments: [pay('2026-11-03', 1200), pay('2026-12-20', 600), pay('2026-12-21', 5000, 'x')],
  });
  assert.deepEqual(
    s.lines.map((l) => [l.name, l.paid, l.left, l.on]),
    [
      ['From before', 500, 0, '2026-11-03'],
      ['November 2026', 1000, 0, '2026-12-20'],
      ['December 2026', 300, 700, '2026-12-20'],
    ],
  );
  assert.deepEqual([s.billed, s.paid, s.left, s.ahead], [2500, 1800, 700, 0]);
  const a = statement({ ...t, opening: -300, bills: [bill('2026-12-01', 200)], payments: [pay('2026-12-02', 50)] });
  assert.deepEqual([a.paid, a.left, a.ahead], [350, 0, 150]);
  assert.equal(fileName('Mercy "A" / Achieng', 'B2', '2026-12-31'), 'Mercy A Achieng B2 Report 2026-12-31');
});

const { readPeople, door } = await import('../src/lib/people.ts');
const homes = ['A1', 'A2', 'B1', 'B2', '101', '102'];
const short = (l) => l.map((p) => [p.unit, p.who, p.tel, p.rent]);
test('a list of tenants is read from a message, however it is written', () => {
  assert.deepEqual(
    short(
      readPeople(
        '1. A1 Mary Wanjiku 0712 345 678 18,000\nHse A2 - John Otieno +254722111222 ksh 18k\nFaith Chebet B1 0733000111\n101: Ali Noor 712000999 25000/=\nTotal 61,000',
        homes,
      ),
    ),
    [
      ['A1', 'Mary Wanjiku', '0712345678', 18000],
      ['A2', 'John Otieno', '0722111222', 18000],
      ['B1', 'Faith Chebet', '0733000111', 0],
      ['101', 'Ali Noor', '0712000999', 25000],
    ],
  );
});
test('a list of tenants is read from a table, with headings or without', () => {
  assert.deepEqual(
    short(
      readPeople(
        'My flats 2026\nHouse No,First Name,Last Name,Phone Number,Monthly Rent,Email\nB02,"Achieng, Mercy",Atieno,712345678,"18,500",Mercy@Mail.com\nB1,Vacant,,,18500,\nTotal,,,,37000,',
        homes,
      ),
    ),
    [
      ['B02', 'Achieng, Mercy Atieno', '0712345678', 18500],
      ['B1', '', '', 18500],
    ],
  );
  assert.equal(door('House B-02'), door('b2'));
  assert.equal(readPeople('B2,Mercy,x@y.co', homes)[0].email, 'x@y.co');
  assert.deepEqual(
    short(
      readPeople(
        [
          ['Grace Wanjiku', 101, 254712345678, 12000],
          ['Ali Noor', 102, 254733000111, 13000],
        ],
        homes,
      ),
    ),
    [
      ['101', 'Grace Wanjiku', '0712345678', 12000],
      ['102', 'Ali Noor', '0733000111', 13000],
    ],
  );
  assert.deepEqual(readPeople('', homes), []);
});
