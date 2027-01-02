'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { db, mayJoin } from '@/lib/db';
import { env } from '@/lib/env';
import { slow } from '@/lib/guard';
import { letter, mail } from '@/lib/mail';
import { deliverSoon } from '@/lib/notify';
import { anyone, me, person } from '@/lib/session';

export async function openAccount(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { name: v.text('a name for your bills'), contact: v.text('your name'), phone: v.phone }),
      p = await person();
    if (!p || !(await mayJoin(p.email, true)))
      throw new Said('New landlords join by early access. Ask for it on our website and we write to you.');
    const id = check(
      await (await db()).rpc('create_account', { p_name: d.name, p_contact: d.contact, p_phone: d.phone }),
    ) as string;
    (await cookies()).set('account', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
    redirect('/properties/new');
  });
}
export async function acceptInvite(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { invite: v.id, name: v.text('your name') });
    const id = check(await (await db()).rpc('accept_invite', { p_invite: d.invite, p_name: d.name })) as string;
    (await cookies()).set('account', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
    redirect('/');
  });
}
export async function switchAccount(f: FormData) {
  const p = await anyone(),
    id = String(f.get('account'));
  if (p.places.some((a) => a.id === id))
    (await cookies()).set('account', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
  redirect('/');
}
export async function saveAccount(_: State, f: FormData) {
  return say(async () => {
    const m = await me(),
      d = read(f, { name: v.text('a name'), contact_name: v.text('your name'), phone: v.phone, email: v.email });
    if (!check(await (await db()).from('accounts').update(d).eq('id', m.account.id).select('id')).length)
      throw new Said('You do not have access to do this.');
    revalidatePath('/', 'layout');
  });
}
export async function invite(_: State, f: FormData) {
  return say(async () => {
    const m = await me(),
      d = read(f, { email: v.email, role: z.enum(['manager', 'caretaker'], 'Please choose what they do.') });
    await slow('invite', m.account.id, 20, 86400);
    check(await (await db()).from('invites').insert({ account_id: m.account.id, ...d }));
    const href = `${env.app}/sign-up?email=${encodeURIComponent(d.email)}`;
    const sent = await mail({
      to: d.email,
      replyTo: m.account.email,
      subject: `${m.name} invites you to Dirisha`,
      text: `${m.name} invites you to help with ${m.account.name} on Dirisha.\n\nSign up with this email address: ${href}\nAlready have an account? Sign in: ${env.app}/start\n\nThe invitation is open for 14 days.`,
      html: letter({
        title: `${m.name} invites you`,
        lines: [
          `You can help with ${m.account.name} as ${d.role === 'manager' ? 'a manager' : 'a caretaker'}. Sign up with this email address and accept.`,
          'The invitation is open for 14 days.',
        ],
        button: { label: 'Accept the invitation', href },
      }),
    });
    revalidatePath('/settings');
    return sent
      ? { ok: 'Invited' }
      : { error: `The invitation is ready, but the email did not go out. Ask them to sign up with ${d.email}.` };
  });
}
export async function takeBackInvite(_: State, f: FormData) {
  return say(async () => {
    const m = await me();
    check(
      await (
        await db()
      )
        .from('invites')
        .delete()
        .eq('id', v.id.parse(f.get('id')))
        .eq('account_id', m.account.id)
        .select('id'),
    );
    revalidatePath('/settings');
  });
}
export async function saveMember(_: State, f: FormData) {
  return say(async () => {
    const m = await me(),
      d = read(f, { user: v.id, role: z.enum(['owner', 'manager', 'caretaker', 'remove']) }),
      t = (await db()).from('members');
    const done =
      d.role === 'remove'
        ? await t.delete().eq('account_id', m.account.id).eq('user_id', d.user).select('role')
        : await t.update({ role: d.role }).eq('account_id', m.account.id).eq('user_id', d.user).select('role');
    if (!check(done).length) throw new Said('You do not have access to do this.');
    revalidatePath('/', 'layout');
  });
}
export async function closeAccount(_: State, f: FormData) {
  return say(async () => {
    const m = await me();
    check(await (await db()).rpc('close_account', { p_account: m.account.id, p_name: String(f.get('name') ?? '') }));
    (await cookies()).delete('account');
    redirect('/start');
  });
}

/** The person proved that the address is theirs, the landlord wrote it for a home. One tap opens it */
export async function claimHome(_: State, f: FormData) {
  return say(async () => {
    const id = check(await (await db()).rpc('claim_home', { p_tenancy: v.id.parse(f.get('home')) })) as string;
    (await cookies()).set('account', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
    deliverSoon();
    redirect('/');
  });
}
export async function setTheme(f: FormData) {
  const to = z.enum(['light', 'dark', 'auto']).catch('light').parse(f.get('theme'));
  (await cookies()).set('theme', to, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
  revalidatePath('/', 'layout');
}
/** Which notices a person wants, and whether they also come by email */
export async function savePrefs(off: string[], mailToo: boolean): Promise<State> {
  return say(async () => {
    const p = await anyone();
    check(
      await (
        await db()
      )
        .from('prefs')
        .upsert({ user_id: p.id, off: z.array(z.string().max(20)).max(20).parse(off), mail: !!mailToo })
        .select('user_id'),
    );
  });
}
export async function savePush(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<State> {
  return say(async () => {
    const d = z
      .object({ endpoint: z.url().max(800), keys: z.object({ p256dh: z.string().max(100), auth: z.string().max(40) }) })
      .parse(sub);
    check(
      await (await db()).rpc('save_push', { p_endpoint: d.endpoint, p_p256dh: d.keys.p256dh, p_auth: d.keys.auth }),
    );
  });
}
export async function stopPush(endpoint: string): Promise<State> {
  return say(async () => {
    check(await (await db()).from('push_subs').delete().eq('endpoint', String(endpoint).slice(0, 800)).select('id'));
  });
}
export async function seenNotices() {
  const p = await anyone();
  await (
    await db()
  )
    .from('notices')
    .update({ seen_at: new Date().toISOString() })
    .eq('user_id', p.id)
    .is('seen_at', null);
}
