// Sums, words, dates, M-Pesa messages and barcodes. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../src/lib/format.ts';
import { findTenant, readMessage } from '../src/lib/mpesa.ts';
import { code39 } from '../src/lib/code39.ts';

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
