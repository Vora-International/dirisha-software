'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { db } from '@/lib/db';
import { labels, type Naming } from '@/lib/naming';
import { manager } from '@/lib/session';
import { KIND, SIZE, type Kind, type Size } from '@/lib/types';

const size = z.enum(Object.keys(SIZE) as [Size, ...Size[]], 'Please choose the kind of home.');
const kind = z.enum(Object.keys(KIND) as [Kind, ...Kind[]], 'Please choose the kind of property.');
const flag = z.preprocess((x) => x === 'on', z.boolean());
const prices = {
  water_price: v.maybeMoney('the water price').transform((x) => x ?? 0),
  power_price: v.maybeMoney('the electricity price').transform((x) => x ?? 0),
  wifi_price: v.maybeMoney('the Wi-Fi price').transform((x) => x ?? 0),
  service_fee: v.maybeMoney('the service charge').transform((x) => x ?? 0),
  service_name: v.text('a name for the service charge', 2, 40),
  due_day: v.whole('the day rent is due (1 to 28)', 1, 28),
};
const pay = {
  pay_kind: z.enum(['', 'paybill', 'till', 'phone']),
  pay_number: z.preprocess(
    (x) => String(x ?? '').trim(),
    z.string().regex(/^[0-9+ ]{0,20}$/, 'Please check the M-Pesa number.'),
  ),
  pay_bank: z.preprocess(
    (x) =>
      String(x ?? '')
        .replace(/\r/g, '')
        .trim(),
    z.string().max(200, 'Please shorten the bank details.'),
  ),
};
export async function addBuilding(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, {
        name: v.text('a name for the property'),
        place: v.maybe(120),
        kind,
        floors: v.whole('the number of floors', 1, 40),
        sizes: z
          .string()
          .transform((x) => x.split(','))
          .pipe(z.array(size).min(1, 'Please add at least one unit.').max(60, 'Up to 60 units on a floor.')),
        naming: z.enum(['letters', 'numbers', 'own']).optional(),
        first: z
          .string()
          .max(1200)
          .optional()
          .transform((x, c) => {
            try {
              return z
                .array(z.string().max(14))
                .max(40)
                .parse(JSON.parse(x || '[]'))
                .map((t) => t.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim());
            } catch {
              c.addIssue({ code: 'custom', message: 'Please check the house numbers.' });
              return z.NEVER;
            }
          }),
        ...prices,
        ...pay,
      });
    const { floors, sizes, naming, first, ...b } = d,
      each = sizes.length,
      s = await db();
    const rents = Object.fromEntries(
      [...new Set(sizes)].map((x) => [x, v.money(`the rent for ${SIZE[x].toLowerCase()}`).parse(f.get('rent:' + x))]),
    );
    if (floors * each > 600) throw new Said('That is more than 600 units. Please add them as two properties.');
    const how: Naming = naming ?? (b.kind === 'flats' ? 'numbers' : 'letters'),
      names = b.kind === 'house' ? ['House'] : labels(how, floors, each, first),
      twice = names.find((x, i) => names.findIndex((y) => y.toLowerCase() === x.toLowerCase()) !== i),
      long = names.find((x) => x.length > 20);
    if (twice) throw new Said(`Two units would be called ${twice}. Please change the first number of one floor.`);
    if (long) throw new Said(`${long} is too long. Please use up to 20 letters.`);
    const { id } = check(
      await s
        .from('buildings')
        .insert({ account_id: m.account.id, ...b })
        .select('id')
        .single(),
    );
    const made = await s.from('units').insert(
      Array.from({ length: floors * each }, (_, i) => ({
        account_id: m.account.id,
        building_id: id,
        label: names[i],
        floor: Math.floor(i / each),
        size: sizes[i % each],
        sort: i,
        rent: rents[sizes[i % each]],
        has_water: b.water_price > 0,
        has_power: b.power_price > 0,
      })),
    );
    if (made.error) {
      await s.from('buildings').update({ archived_at: new Date().toISOString() }).eq('id', id);
      check(made);
    }
    (await cookies()).set('building', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
    revalidatePath('/', 'layout');
    redirect(`/tenants/new?b=${id}`);
  });
}
export async function saveBuilding(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, {
        id: v.id,
        name: v.text('a name for the property'),
        place: v.maybe(120),
        kind,
        bill_note: v.maybe(240),
        read_day: v.whole('the meter day (1 to 28)', 1, 28),
        remind: flag,
        remind_before: v.whole('the days before', 1, 10),
        remind_every: v.whole('the days between reminders', 1, 14),
        ...prices,
        ...pay,
      }),
      { id, ...b } = d;
    if (!check(await (await db()).from('buildings').update(b).eq('id', id).select('id')).length)
      throw new Said('That property was not found.');
    revalidatePath('/', 'layout');
  });
}
export async function archiveBuilding(_: State, f: FormData) {
  return say(async () => {
    await manager();
    check(
      await (
        await db()
      )
        .from('buildings')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', v.id.parse(f.get('id')))
        .select('id'),
    );
    (await cookies()).delete('building');
    revalidatePath('/', 'layout');
    redirect('/properties');
  });
}
export async function addHome(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, {
        building_id: v.id,
        label: v.text('a name for the home', 1, 20),
        size,
        floor: v.whole('the floor', 0, 60),
        rent: v.money('the rent'),
        has_water: flag,
        has_power: flag,
      });
    check(await (await db()).from('units').insert({ account_id: m.account.id, sort: 9999, ...d }));
    revalidatePath('/', 'layout');
  });
}
export async function saveHome(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const { id, ...d } = read(f, {
      id: v.id,
      label: v.text('a name for the home', 1, 20),
      size,
      floor: v.whole('the floor', 0, 60),
      rent: v.money('the rent'),
      has_water: flag,
      has_power: flag,
    });
    if (!check(await (await db()).from('units').update(d).eq('id', id).select('id')).length)
      throw new Said('That home was not found.');
    revalidatePath('/', 'layout');
  });
}
export async function archiveHome(_: State, f: FormData) {
  return say(async () => {
    await manager();
    check(
      await (
        await db()
      )
        .from('units')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', v.id.parse(f.get('id')))
        .select('id'),
    );
    revalidatePath('/', 'layout');
    redirect('/properties');
  });
}
