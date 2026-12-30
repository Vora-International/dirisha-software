import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';

export type Role = 'owner' | 'manager' | 'caretaker';
export type Account = { id: string; name: string; contact_name: string; phone: string; email: string };
export type Building = {
  id: string;
  name: string;
  place: string;
  water_price: number;
  power_price: number;
  service_name: string;
  service_fee: number;
  due_day: number;
  pay_kind: '' | 'paybill' | 'till' | 'phone';
  pay_number: string;
  pay_bank: string;
  bill_note: string;
};

/** Who is asking. The login service checks the session, not only our cookie. */
export const person = cache(async () => {
  const { data } = await (await db()).auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email ?? '' } : null;
});

export const me = cache(async () => {
  const p = await person();
  if (!p) redirect('/sign-in');
  const { data, error } = await (
    await db()
  )
    .from('members')
    .select('role, name, accounts(id, name, contact_name, phone, email)')
    .eq('user_id', p.id)
    .order('created_at');
  if (error) throw new Error(error.message);
  const all = (data ?? []).map((r) => ({
    role: r.role as Role,
    name: r.name as string,
    account: r.accounts as unknown as Account,
  }));
  if (!all.length) redirect('/start');
  const chosen = (await cookies()).get('account')?.value;
  const now = all.find((a) => a.account.id === chosen) ?? all[0];
  return { ...p, ...now, all, runs: now.role !== 'caretaker', owns: now.role === 'owner' };
});

/** For pages and actions only managers and owners may use. The database checks again. */
export async function manager() {
  const m = await me();
  if (!m.runs) redirect('/');
  return m;
}

export const buildings = cache(async () => {
  const m = await me();
  const { data, error } = await (
    await db()
  )
    .from('buildings')
    .select()
    .eq('account_id', m.account.id)
    .is('archived_at', null)
    .order('created_at');
  if (error) throw new Error(error.message);
  return data as Building[];
});

export async function building(id?: string) {
  const all = await buildings();
  if (!all.length) redirect((await me()).runs ? '/buildings/new' : '/settings');
  const last = (await cookies()).get('building')?.value;
  return { all, now: all.find((b) => b.id === id) ?? all.find((b) => b.id === last) ?? all[0] };
}
