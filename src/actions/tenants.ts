'use server';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { dropFiles, keepFile } from '@/lib/files';
import { slow } from '@/lib/guard';
import { letter, mail } from '@/lib/mail';
import { deliverSoon } from '@/lib/notify';
import { manager, me } from '@/lib/session';

const flag = z.preprocess((x) => x === 'on', z.boolean());
const tenant = {
  name: v.text('the name of the tenant'),
  phone: v.maybePhone,
  email: v.maybeEmail,
  rent: v.money('the rent'),
  deposit: v.maybeMoney('the deposit').transform((x) => x ?? 0),
  opening: v.maybeMoney('what they owe already', -1e8).transform((x) => x ?? 0),
  water_start: v.maybeMoney('the water meter number'),
  power_start: v.maybeMoney('the electricity meter number'),
  wifi: flag,
  start_date: v.date('the day they moved in'),
};
export async function addTenant(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, { unit_id: v.id, kin: v.maybe(120), ...tenant });
    check(await (await db()).from('tenancies').insert({ account_id: m.account.id, ...d }));
    if (d.email && f.get('invite') === 'on') after(() => inviteByMail(m.account, d.name, d.email));
    revalidatePath('/', 'layout');
  });
}
/** Many tenants on one page. Rows without a name are skipped. Either all are saved or none. */
export async function addTenants(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      start_date = v.date('the month they start').parse(f.get('start_date')),
      rows: ({ account_id: string; name: string; email: string } & Record<string, unknown>)[] = [];
    for (const u of f.getAll('unit').map(String).slice(0, 600)) {
      const g = (k: string) => f.get(`${k}:${u}`);
      if (!String(g('name') ?? '').trim()) continue;
      const r = z.object({ unit_id: v.id, ...tenant }).safeParse({
        unit_id: u,
        start_date,
        ...Object.fromEntries(
          ['name', 'phone', 'email', 'rent', 'deposit', 'opening', 'water_start', 'power_start', 'wifi'].map((k) => [
            k,
            g(k),
          ]),
        ),
      });
      if (!r.success) throw new Said(`Home ${g('label')}: ${r.error.issues[0].message}`);
      rows.push({ account_id: m.account.id, ...r.data });
    }
    if (!rows.length) throw new Said('Please add at least one name, or press Later.');
    check(await (await db()).from('tenancies').insert(rows));
    if (f.get('invite') === 'on')
      after(async () => {
        for (const r of rows) if (r.email) await inviteByMail(m.account, r.name, r.email);
      });
    revalidatePath('/', 'layout');
    redirect('/properties');
  });
}
export async function saveTenant(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const { id, ...d } = read(f, {
      id: v.id,
      name: tenant.name,
      phone: v.maybePhone,
      email: v.maybeEmail,
      rent: tenant.rent,
      deposit: tenant.deposit,
      wifi: flag,
      kin: v.maybe(120),
    });
    if (!check(await (await db()).from('tenancies').update(d).eq('id', id).select('id')).length)
      throw new Said('That tenant was not found.');
    revalidatePath('/', 'layout');
  });
}
export async function nextCharge(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, {
      id: v.id,
      next_name: v.text('what it is for', 2, 60),
      next_amount: v.money('the amount', -1e7),
    });
    check(
      await (
        await db()
      )
        .from('tenancies')
        .update({ next_name: d.next_amount ? d.next_name : '', next_amount: d.next_amount })
        .eq('id', d.id)
        .select('id'),
    );
    revalidatePath('/', 'layout');
    return { ok: d.next_amount ? 'It will be on the next bill' : 'Taken off' };
  });
}
export async function forgetTenant(_: State, f: FormData) {
  return say(async () => {
    await dropFiles(check(await (await db()).rpc('forget_tenant', { p_tenancy: v.id.parse(f.get('id')) })) as string[]);
    revalidatePath('/', 'layout');
    return { ok: 'Their name, phone and email are gone. The sums stay.' };
  });
}

/** Writes to a tenant that they can have their own login. The address must be the one saved for their home */
async function inviteByMail(account: { name: string; phone: string; email: string }, name: string, to: string) {
  const href = `${env.app}/sign-up?email=${encodeURIComponent(to)}`;
  return mail({
    to,
    fromName: account.name,
    replyTo: account.email,
    subject: `${account.name}: your home, bills and receipts in one place`,
    text: `Hello ${name.split(' ')[0]},\n\nyou can now see your bills, meters and receipts online, and report repairs. Sign up with this email address: ${href}\n\n${account.name}, ${account.phone}`,
    html: letter({
      from: account.name,
      title: 'Your home, in one place',
      lines: [
        `Hello ${name.split(' ')[0]}, you can now see your bills, your meters and your receipts, send proof when you pay, and report repairs.`,
        'Sign up with this email address and your home is there.',
      ],
      button: { label: 'Open my home', href },
      foot: `${account.name}, ${account.phone}. Reply to this email to reach them.`,
    }),
  });
}
export async function inviteTenant(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      t = check(
        await (
          await db()
        )
          .from('tenancies')
          .select('name, email, user_id')
          .eq('id', v.id.parse(f.get('id')))
          .eq('account_id', m.account.id)
          .maybeSingle(),
      ) as { name: string; email: string; user_id: string | null } | null;
    if (!t?.email) throw new Said('Add their email address first.');
    if (t.user_id) throw new Said('They have joined already.');
    await slow('invite', m.account.id, 200, 86400);
    if (!(await inviteByMail(m.account, t.name, t.email)))
      throw new Said('The email did not go out. Please try again in a few minutes.');
    return { ok: `Sent to ${t.email}` };
  });
}
export async function addFile(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, { id: v.id, name: v.text('a name for the file', 1, 120), shared: flag });
    const path = await keepFile(f.get('file'), `${m.account.id}/${d.shared ? 't' : 'private'}/${d.id}`);
    if (!path) throw new Said('Please choose a file.');
    check(await (await db()).rpc('add_file', { p_tenancy: d.id, p_name: d.name, p_path: path, p_shared: d.shared }));
    deliverSoon();
    revalidatePath('/', 'layout');
  });
}
export async function removeFile(_: State, f: FormData) {
  return say(async () => {
    await manager();
    await dropFiles([check(await (await db()).rpc('remove_file', { p_file: v.id.parse(f.get('id')) })) as string]);
    revalidatePath('/', 'layout');
  });
}

// ───────────── moving out ─────────────
const refresh = () => {
  deliverSoon();
  revalidatePath('/', 'layout');
};
export async function askMove(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { id: v.id, leave_on: v.date('the last day'), why: v.maybe(200) });
    check(await (await db()).rpc('ask_move', { p_tenancy: d.id, p_on: d.leave_on, p_why: d.why }));
    refresh();
  });
}
/** The home is checked before anyone leaves: what is damaged, what it costs, with photos */
export async function checkMove(_: State, f: FormData) {
  return say(async () => {
    const m = await me(),
      d = read(f, { id: v.id, unit: v.id, note: v.maybe(300) }),
      items = [];
    for (let i = 0; i < 30; i++) {
      const what = String(f.get(`what:${i}`) ?? '').trim();
      if (!what) continue;
      items.push({
        what: v.text('what is damaged', 2, 120).parse(what),
        amount: v.money(`what "${what.slice(0, 30)}" costs`).parse(f.get(`amount:${i}`)),
        file:
          (await keepFile(f.get(`file:${i}`), `${m.account.id}/home/${d.unit}`)) ??
          (String(f.get(`had:${i}`) ?? '') || null),
      });
    }
    check(await (await db()).rpc('check_move', { p_move: d.id, p_items: items, p_note: d.note }));
    refresh();
  });
}
export async function settleMove(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, ref: v.maybe(60) });
    check(await (await db()).rpc('settle_move', { p_move: d.id, p_ref: d.ref }));
    refresh();
    return { ok: 'Settled. The home is free from that day.' };
  });
}
export async function stopMove(_: State, f: FormData) {
  return say(async () => {
    check(await (await db()).rpc('stop_move', { p_move: v.id.parse(f.get('id')) }));
    refresh();
  });
}
