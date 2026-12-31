'use server';
import { revalidatePath } from 'next/cache';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { asServer, db } from '@/lib/db';
import { env } from '@/lib/env';
import { slow } from '@/lib/guard';
import { letter, mail } from '@/lib/mail';
import { deliverSoon } from '@/lib/notify';
import { manager, me, person } from '@/lib/session';
import { canText } from '@/lib/text';
import { register } from '@/lib/till';

/** Connects a paybill or till, so that payments show up by themselves */
export async function connectTill(_: State, f: FormData) {
  return say(async () => {
    const m = await me(),
      d = read(f, {
        number: v.text('the number', 5, 12),
        key: v.text('the consumer key', 10, 200),
        secret: v.text('the consumer secret', 10, 200),
      });
    await slow('till', m.account.id, 10, 3600);
    const id = check(await (await db()).rpc('connect_till', { p_account: m.account.id, p_number: d.number })) as string,
      token = check(await asServer().rpc('till_token', { p_till: id })) as string;
    await register(d.number.replace(/\D/g, ''), d.key, d.secret, token);
    check(await asServer().rpc('till_live', { p_till: id }));
    revalidatePath('/', 'layout');
    return { ok: 'Connected. The next payment shows up by itself' };
  });
}
export async function dropTill(_: State, f: FormData) {
  return say(async () => {
    check(await (await db()).rpc('drop_till', { p_till: v.id.parse(f.get('id')) }));
    revalidatePath('/', 'layout');
  });
}
/** Money that arrived and nobody knows whose it is */
export async function placeArrival(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, tenancy: v.id });
    check(await (await db()).rpc('place_arrival', { p_arrival: d.id, p_tenancy: d.tenancy }));
    deliverSoon();
    revalidatePath('/', 'layout');
    return { ok: 'In the books' };
  });
}
export async function otherArrival(_: State, f: FormData) {
  return say(async () => {
    await manager();
    check(await (await db()).rpc('other_arrival', { p_arrival: v.id.parse(f.get('id')) }));
    revalidatePath('/', 'layout');
  });
}
export async function setTexts(_: State, f: FormData) {
  return say(async () => {
    const m = await me();
    if (!canText()) throw new Said('Texts are not ready yet.');
    check(await (await db()).rpc('set_texts', { p_account: m.account.id, p_on: f.get('on') === '1' }));
    revalidatePath('/settings');
  });
}

/** Lets a landlord in, and writes to them */
export async function addGuest(_: State, f: FormData) {
  return say(async () => {
    const p = await person(),
      d = read(f, { email: v.email, name: v.maybe(80) });
    if (!p) throw new Said('Please sign in again.');
    check(await (await db()).rpc('add_guest', { p_email: d.email, p_name: d.name }));
    const href = `${env.app}/sign-up?email=${encodeURIComponent(d.email)}`,
      hello = d.name ? `Hello ${d.name.split(' ')[0]}, your` : 'Your';
    const sent = await mail({
      to: d.email,
      subject: 'Your place on Dirisha is ready',
      text: `${hello} place on Dirisha is ready. Choose a password here: ${href}\n\nAdd your first building in about two minutes.`,
      html: letter({
        title: 'Your place is ready',
        lines: [`${hello} place on Dirisha is ready. Choose a password, then add your first building.`],
        button: { label: 'Open Dirisha', href },
      }),
    });
    revalidatePath('/early');
    return sent
      ? { ok: 'They are in' }
      : { error: 'They may join, but the email did not go out. Send them this link: ' + href };
  });
}
export async function dropGuest(_: State, f: FormData) {
  return say(async () => {
    check(await (await db()).rpc('drop_guest', { p_email: String(f.get('email') ?? '') }));
    revalidatePath('/early');
  });
}
