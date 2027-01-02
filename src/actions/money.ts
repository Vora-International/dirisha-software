'use server';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import * as v from '@/lib/act';
import { check, read, Said, say, type State } from '@/lib/act';
import { db } from '@/lib/db';
import { keepFile } from '@/lib/files';
import { slow } from '@/lib/guard';
import { deliverSoon } from '@/lib/notify';
import { mailPaper, openPaper } from '@/lib/papers';
import { anyone, manager, tenant } from '@/lib/session';
import { COST, ISSUE } from '@/lib/types';

const flag = z.preprocess((x) => x === 'on', z.boolean());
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
    deliverSoon();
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
    deliverSoon();
    revalidatePath('/', 'layout');
    // The payment is safe now. The receipt page sends the email itself and says when it is out, so nobody waits here
    redirect(`/receipts/${id}?new=1${d.email ? '&send=1' : ''}`);
  });
}

/** A tenant says: I have paid. The message, a code or a screenshot is the proof, and the landlord confirms it */
export async function sendProof(_: State, f: FormData) {
  return say(async () => {
    const { my } = await tenant(),
      d = read(f, {
        amount: v.money('the amount', 1),
        paid_on: v.date('the date'),
        method: z.enum(['mpesa', 'airtel', 'bank', 'cash', 'other']),
        reference: v.maybe(40),
        message: v.maybe(600),
        months: v.whole('the months', 0, 12),
        key: v.id,
      });
    const file = await keepFile(f.get('file'), `${my.account_id}/t/${my.id}`);
    if (!d.reference && !d.message && !file && d.method !== 'cash')
      throw new Said('Add the message, the code or a screenshot, so your landlord can find the money.');
    check(
      await (
        await db()
      ).rpc('send_proof', {
        p_tenancy: my.id,
        p_amount: d.amount,
        p_paid_on: d.paid_on,
        p_method: d.method,
        p_reference: d.reference,
        p_message: d.message,
        p_file: file,
        p_months: d.months,
        p_key: d.key,
      }),
    );
    deliverSoon();
    revalidatePath('/', 'layout');
    return { ok: 'Sent. You get a receipt when it is confirmed.' };
  });
}
export async function answerProof(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, yes: z.enum(['1', '0']), amount: v.maybeMoney('the amount', 1), why: v.maybe(200) });
    const pay = check(
      (await (
        await db()
      ).rpc('answer_proof', {
        p_proof: d.id,
        p_yes: d.yes === '1',
        p_amount: d.amount,
        p_why: d.why,
      })) as { data: string | null; error: null },
    ) as string | null;
    deliverSoon();
    if (pay)
      after(async () => {
        await sendPapers('receipt', [pay]).catch(() => {}); // no email address is fine, the receipt is in the app
      });
    revalidatePath('/', 'layout');
    return { ok: pay ? 'Confirmed. The receipt is on its way.' : 'The tenant is told.' };
  });
}
export async function remind(ids: string[]): Promise<State> {
  return say(async () => {
    await manager();
    const who = z.array(v.id).min(1).max(1000).parse(ids),
      n = check(await (await db()).rpc('remind', { p_tenancies: who })) as unknown as number,
      rest = new Set(who).size - n;
    deliverSoon();
    return {
      ok: n
        ? `${n} ${n === 1 ? 'reminder is' : 'reminders are'} on the way.` +
          (rest > 0 ? ` ${rest} ${rest === 1 ? 'was' : 'were'} reminded today already, or cannot be reached.` : '')
        : 'They were reminded today already, or have no email and no login.',
    };
  });
}
export async function addCost(_: State, f: FormData) {
  return say(async () => {
    const m = await manager(),
      d = read(f, {
        building_id: v.id,
        kind: z.enum(Object.keys(COST) as [keyof typeof COST], 'Please choose what it was for.'),
        note: v.maybe(120),
        amount: v.money('the amount', 0.01),
        spent_on: v.date('the date'),
      });
    check(await (await db()).from('costs').insert({ account_id: m.account.id, ...d }));
    revalidatePath('/', 'layout');
  });
}
export async function cancelCost(_: State, f: FormData) {
  return say(async () => {
    await manager();
    const d = read(f, { id: v.id, why: v.text('why', 3, 200) });
    const done = check(
      await (
        await db()
      )
        .from('costs')
        .update({ void_at: new Date().toISOString(), void_why: d.why })
        .eq('id', d.id)
        .select('id'),
    );
    if (!done.length) throw new Said('This cost was cancelled already.');
    revalidatePath('/', 'layout');
  });
}
export async function saveChart(name: string, spec: object): Promise<State> {
  return say(async () => {
    const m = await manager(),
      s = await db();
    const { count } = await s
      .from('charts')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', m.account.id);
    if ((count ?? 0) >= 12) throw new Said('Twelve charts fit in your reports. Remove one first.');
    check(await s.from('charts').insert({ account_id: m.account.id, name: v.text('a name').parse(name), spec }));
    revalidatePath('/', 'layout');
    return { ok: 'It is in your reports now.' };
  });
}
export async function removeChart(_: State, f: FormData) {
  return say(async () => {
    await manager();
    check(
      await (
        await db()
      )
        .from('charts')
        .delete()
        .eq('id', v.id.parse(f.get('id')))
        .select('id'),
    );
    revalidatePath('/', 'layout');
  });
}

// ───────────── repairs ─────────────
export async function addIssue(_: State, f: FormData) {
  return say(async () => {
    const p = await anyone(),
      d = read(f, {
        unit: v.id,
        kind: z.enum(Object.keys(ISSUE) as [keyof typeof ISSUE], 'Please choose what it is about.'),
        body: v.text('what is wrong', 3, 600),
      });
    const folder = p.team
        ? `${p.team.account.id}/home/${d.unit}`
        : `${(await tenant()).my.account_id}/home/${p.home!.id}`,
      file = await keepFile(f.get('file'), folder);
    check(await (await db()).rpc('add_issue', { p_unit: d.unit, p_kind: d.kind, p_body: d.body, p_file: file }));
    deliverSoon();
    revalidatePath('/', 'layout');
  });
}
export async function setIssue(_: State, f: FormData) {
  return say(async () => {
    const d = read(f, { id: v.id, state: z.enum(['seen', 'done']), note: v.maybe(300) });
    const { error } = await (await db()).rpc('set_issue', { p_issue: d.id, p_state: d.state, p_note: d.note });
    check({ data: true, error });
    deliverSoon();
    revalidatePath('/', 'layout');
  });
}
export async function saveMyDetails(_: State, f: FormData) {
  return say(async () => {
    const { my } = await tenant(),
      d = read(f, { phone: v.maybePhone, kin: v.maybe(120), show_phone: flag });
    const { error } = await (
      await db()
    ).rpc('save_my_details', {
      p_tenancy: my.id,
      p_phone: d.phone,
      p_kin: d.kin,
      p_show_phone: d.show_phone,
    });
    check({ data: true, error });
    revalidatePath('/', 'layout');
  });
}
