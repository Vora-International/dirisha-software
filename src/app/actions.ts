'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { allow, db, loginLink } from '@/lib/db';
import { env } from '@/lib/env';
import { letter, mail } from '@/lib/mail';
import { mailPaper, openPaper } from '@/lib/papers';
import { manager, me, person } from '@/lib/session';

const password = z
  .string('Please choose a password.')
  .min(10, 'Please use at least 10 letters or numbers.')
  .max(72, 'Please use at most 72 letters.');
const ip = async () => {
  const h = await headers();
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
};
const slow = async (what: string, who: string, max: number, seconds: number) => {
  if (!(await allow(`${what}:${who}`, max, seconds)))
    throw new Said('Too many tries. Please wait a few minutes and try again.');
};
const inside = (to: unknown) => (typeof to === 'string' && /^\/(?![/\\])[\w\-/]*$/.test(to) ? to : '/');

// ───────────── signing in ─────────────
export async function signIn(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, {
      email: v.email,
      password: z.string('Please add your password.').min(1, 'Please add your password.').max(72),
    });
    const from = await ip();
    await slow('in-ip', from, 60, 600);
    await slow('in', `${d.email} ${from}`, 10, 600); // by place, so that a stranger elsewhere cannot lock the owner out
    await slow('in-all', d.email, 60, 600);
    const { error } = await (await db()).auth.signInWithPassword(d);
    if (error?.code === 'email_not_confirmed')
      throw new Said(
        'Please open the email we sent you and confirm your address first. You can sign up again to get a new one.',
      );
    if (error?.code === 'invalid_credentials') throw new Said('The email or the password is not right.');
    if (error) {
      console.error('sign in', error.code);
      throw new Said('Signing in did not work just now. Please try again.');
    }
    redirect(inside(f.get('next')));
  });
}
export async function signUp(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { email: v.email, password, agree: z.literal('on', 'Please tick the box to agree.') });
    await slow('up-ip', await ip(), 10, 3600);
    await slow('up', d.email, 4, 3600);
    const { token, code } = await loginLink('signup', d.email, d.password);
    // The answer is the same whether or not the address is known, so nobody can find out who has an account
    const sent = token
      ? await mail({
          to: d.email,
          subject: 'Confirm your email for Dirisha',
          text: `Welcome to Dirisha.\n\nConfirm your email here: ${env.app}/confirm?t=${token}&k=signup\n\nIf you did not sign up, you can ignore this email.`,
          html: letter({
            title: 'Welcome to Dirisha',
            lines: ['One tap confirms your email. Then you can add your building.'],
            button: { label: 'Confirm my email', href: `${env.app}/confirm?t=${token}&k=signup` },
            foot: 'If you did not sign up, you can ignore this email.',
          }),
        })
      : code === 'email_exists'
        ? await mail({
            to: d.email,
            subject: 'You already have a Dirisha account',
            text: `You already have an account. Sign in here: ${env.app}/sign-in\nForgot your password? ${env.app}/forgot`,
            html: letter({
              title: 'You already have an account',
              lines: [
                'Someone, probably you, tried to sign up with this email. You can sign in, or choose a new password if you forgot it.',
              ],
              button: { label: 'Sign in', href: `${env.app}/sign-in` },
            }),
          })
        : (console.error('sign up', code), false);
    if (!sent) throw new Said('We could not send the email just now. Please try again in a few minutes.');
    return { ok: d.email };
  });
}
export async function forgot(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { email: v.email });
    await slow('forgot-ip', await ip(), 10, 3600);
    await slow('forgot', d.email, 4, 3600);
    const { token } = await loginLink('recovery', d.email);
    if (
      token &&
      !(await mail({
        to: d.email,
        subject: 'Choose a new password for Dirisha',
        text: `Choose a new password here: ${env.app}/confirm?t=${token}&k=recovery\n\nThe link works once, for one hour.`,
        html: letter({
          title: 'Choose a new password',
          lines: ['The button works once, for one hour. If you did not ask for this, you can ignore this email.'],
          button: { label: 'Choose a new password', href: `${env.app}/confirm?t=${token}&k=recovery` },
        }),
      }))
    )
      throw new Said('We could not send the email just now. Please try again in a few minutes.');
    return { ok: d.email };
  });
}
export async function confirm(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, {
      t: z.string().regex(/^[\w-]{20,200}$/, 'This link is not complete. Please open it from the email again.'),
      k: z.enum(['signup', 'recovery'], 'This link is not complete.'),
    });
    await slow('confirm-ip', await ip(), 20, 600);
    const { error } = await (await db()).auth.verifyOtp({ token_hash: d.t, type: d.k });
    if (error)
      throw new Said(
        d.k === 'signup'
          ? 'This link was used already or is too old. Try to sign in, or sign up again to get a new one.'
          : 'This link was used already or is too old. Please ask for a new one.',
      );
    redirect(d.k === 'signup' ? '/' : '/new-password');
  });
}
export async function newPassword(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { password }),
      p = await person();
    if (!p) redirect('/sign-in');
    await slow('password', p.id, 10, 3600);
    const { error } = await (await db()).auth.updateUser({ password: d.password });
    if (error) {
      console.error('new password', error.code);
      throw new Said(
        error.code === 'same_password'
          ? 'This is already your password. Please choose a new one.'
          : 'The password was not changed. Please ask for a new link and try again.',
      );
    }
    await (await db()).auth.signOut({ scope: 'others' });
    redirect('/');
  });
}

// ───────────── account and team ─────────────
export async function openAccount(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { name: v.text('a name for your bills'), contact: v.text('your name'), phone: v.phone });
    const id = check(
      await (await db()).rpc('create_account', { p_name: d.name, p_contact: d.contact, p_phone: d.phone }),
    ) as string;
    (await cookies()).set('account', id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 });
    redirect('/buildings/new');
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
  const m = await me(),
    id = String(f.get('account'));
  if (m.all.some((a) => a.account.id === id))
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

// ───────────── buildings and homes ─────────────
const prices = {
  water_price: v.money('the water price'),
  power_price: v.money('the electricity price'),
  service_fee: v.money('the service charge'),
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
        name: v.text('a name for the building'),
        place: v.maybe(120),
        floors: v.whole('the number of floors', 1, 40),
        each: v.whole('the homes on a floor', 1, 60),
        rent: v.money('the rent'),
        ...prices,
        ...pay,
      });
    const { floors, each, rent, ...b } = d,
      s = await db();
    if (floors * each > 600) throw new Said('That is more than 600 homes. Please add them as two buildings.');
    const { id } = check(
      await s
        .from('buildings')
        .insert({ account_id: m.account.id, ...b })
        .select('id')
        .single(),
    );
    const letter_ = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26));
    const made = await s.from('units').insert(
      Array.from({ length: floors * each }, (_, i) => ({
        account_id: m.account.id,
        building_id: id,
        label: floors === 1 ? String(i + 1) : letter_(Math.floor(i / each)) + ((i % each) + 1),
        sort: i,
        rent,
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
        name: v.text('a name for the building'),
        place: v.maybe(120),
        bill_note: v.maybe(240),
        ...prices,
        ...pay,
      }),
      { id, ...b } = d;
    if (!check(await (await db()).from('buildings').update(b).eq('id', id).select('id')).length)
      throw new Said('That building was not found.');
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
    redirect('/settings');
  });
}
const flag = z.preprocess((x) => x === 'on', z.boolean());
export async function addHome(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, {
        building_id: v.id,
        label: v.text('a name for the home', 1, 20),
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
    redirect('/');
  });
}

// ───────────── tenants ─────────────
const tenant = {
  name: v.text('the name of the tenant'),
  phone: v.maybePhone,
  email: v.maybeEmail,
  rent: v.money('the rent'),
  deposit: v.maybeMoney('the deposit').transform((x) => x ?? 0),
  opening: v.maybeMoney('what they owe already', -1e8).transform((x) => x ?? 0),
  water_start: v.maybeMoney('the water meter number'),
  power_start: v.maybeMoney('the electricity meter number'),
  start_date: v.date('the day they moved in'),
};
export async function addTenant(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, { unit_id: v.id, ...tenant });
    check(await (await db()).from('tenancies').insert({ account_id: m.account.id, ...d }));
    revalidatePath('/', 'layout');
  });
}
/** Many tenants on one page. Rows without a name are skipped. Either all are saved or none. */
export async function addTenants(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      start_date = v.date('the month they start').parse(f.get('start_date')),
      rows = [];
    for (const u of f.getAll('unit').map(String).slice(0, 600)) {
      const g = (k: string) => f.get(`${k}:${u}`);
      if (!String(g('name') ?? '').trim()) continue;
      const r = z.object({ unit_id: v.id, ...tenant }).safeParse({
        unit_id: u,
        start_date,
        ...Object.fromEntries(
          ['name', 'phone', 'email', 'rent', 'deposit', 'opening', 'water_start', 'power_start'].map((k) => [k, g(k)]),
        ),
      });
      if (!r.success) throw new Said(`Home ${g('label')}: ${r.error.issues[0].message}`);
      rows.push({ account_id: m.account.id, ...r.data });
    }
    if (!rows.length) throw new Said('Please add at least one name, or press Later.');
    check(await (await db()).from('tenancies').insert(rows));
    revalidatePath('/', 'layout');
    redirect('/');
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
export async function endTenancy(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, end_date: v.date('the last day') });
    check(await (await db()).from('tenancies').update({ end_date: d.end_date }).eq('id', d.id).select('id'));
    revalidatePath('/', 'layout');
  });
}
export async function forgetTenant(_: State, f: FormData) {
  return say(async () => {
    check(await (await db()).rpc('forget_tenant', { p_tenancy: v.id.parse(f.get('id')) }));
    revalidatePath('/', 'layout');
    return { ok: 'Their name, phone and email are gone. The sums stay.' };
  });
}

// ───────────── bills, payments, receipts ─────────────
export async function makeBills(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, {
      building: v.id,
      period: z.string().regex(/^20\d\d-\d\d$/),
      unit: z.union([v.id, z.undefined()]).optional(),
    });
    const r = check(
      await (
        await db()
      ).rpc('make_bills', { p_building: d.building, p_period: d.period + '-01', p_units: d.unit ? [d.unit] : null }),
    ) as { label: string; result: string }[];
    revalidatePath('/', 'layout');
    const made = r.filter((x) => x.result === 'made').length,
      wait = r.filter((x) => x.result.startsWith('no '));
    if (!made && wait.length)
      throw new Said(
        `These homes still need a reading: ${wait
          .slice(0, 12)
          .map((x) => x.label)
          .join(', ')}${wait.length > 12 ? ' and more' : ''}.`,
      );
    return {
      ok: `${made} ${made === 1 ? 'bill is' : 'bills are'} ready.${
        wait.length
          ? ` Waiting for a reading: ${wait
              .slice(0, 12)
              .map((x) => x.label)
              .join(', ')}.`
          : ''
      }`,
    };
  });
}
/** Sends up to five papers at the same time. Answers for each one, so that one wrong address does not stop the others */
export async function sendPapers(kind: 'bill' | 'receipt', ids: string[]): Promise<{ error?: string; to?: string }[]> {
  const list = z.array(v.id).min(1).max(5).parse(ids),
    table = z.enum(['bill', 'receipt']).parse(kind) === 'bill' ? 'bills' : 'payments';
  const m = await manager(),
    s = await db();
  const out = await Promise.all(
    list.map(async (id) => {
      let to = '';
      const said = await say(async () => {
        const row = check(
          await s
            .from(table)
            .select('token, void_at, tenancies(email)')
            .eq('id', id)
            .eq('account_id', m.account.id)
            .maybeSingle(),
        ) as unknown as { token: string; void_at: string | null; tenancies: { email: string } } | null;
        if (!row) throw new Said('That was not found.');
        if (row.void_at) throw new Said('This one is cancelled.');
        to = row.tenancies.email;
        if (!to) throw new Said('This tenant has no email address yet. Add it, or share the link.');
        await slow('mail', m.account.id, 400, 86400);
        const p = await openPaper(row.token);
        if (!p || !(await mailPaper(p, row.token, to)))
          throw new Said('The email did not go out. Please try again in a few minutes.');
        check(await s.rpc('mark_sent', { p_kind: kind, p_id: id, p_to: to }));
      });
      return said?.error ? { error: said.error } : { to };
    }),
  );
  revalidatePath('/', 'layout');
  return out;
}
export async function cancelPaper(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, kind: z.enum(['bill', 'receipt']), why: v.text('why', 3, 200) });
    const s = await db();
    check(
      d.kind === 'bill'
        ? await s.rpc('cancel_bill', { p_bill: d.id, p_why: d.why })
        : await s.rpc('cancel_payment', { p_payment: d.id, p_why: d.why }),
    );
    revalidatePath('/', 'layout');
  });
}
export async function addPayment(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, {
      tenancy: z.uuid('Please choose the home.'),
      amount: v.money('the amount', 0.01),
      paid_on: v.date('the date'),
      method: z.enum(['mpesa', 'airtel', 'bank', 'cash', 'other']),
      reference: v.maybe(40),
      note: v.maybe(200),
      key: v.id,
      email: flag,
    });
    const id = check(
      await (
        await db()
      ).rpc('add_payment', {
        p_tenancy: d.tenancy,
        p_amount: d.amount,
        p_paid_on: d.paid_on,
        p_method: d.method,
        p_reference: d.reference,
        p_note: d.note,
        p_key: d.key,
      }),
    ) as string;
    revalidatePath('/', 'layout');
    // The payment is safe now. The receipt page sends the email itself and says when it is out, so nobody waits here
    redirect(`/receipts/${id}?new=1${d.email ? '&send=1' : ''}`);
  });
}
