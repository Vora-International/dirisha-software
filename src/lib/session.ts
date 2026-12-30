import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { check } from './act';
import { db } from './db';
import type { Building, HomeNow, MyHome, Role, Todo } from './types';

export type { Building, Role } from './types';
type Account = { id: string; name: string; contact_name: string; phone: string; email: string };
type Who = {
  members: { role: Role; name: string; account: Account }[];
  homes: { id: string; name: string; label: string; building: string; account: string; ended: boolean }[];
  unseen: number;
};

/** Who is asking. The login service checks the session, not only our cookie. */
export const person = cache(async () => {
  const { data } = await (await db()).auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email ?? '' } : null;
});

/** Everyone who is signed in: a landlord's team or a tenant. One person can be both, and chooses in the settings. */
export const anyone = cache(async () => {
  const p = await person();
  if (!p) redirect('/sign-in');
  const { members, homes, unseen } = check(await (await db()).rpc('who_am_i')) as Who;
  if (!members.length && !homes.length) redirect('/start');
  const chosen = (await cookies()).get('account')?.value;
  const home = homes.find((h) => h.id === chosen),
    team = home ? undefined : (members.find((m) => m.account.id === chosen) ?? members[0]);
  const places = [
    ...members.map((m) => ({ id: m.account.id, name: m.account.name })),
    ...homes.map((h) => ({ id: h.id, name: `Home ${h.label}, ${h.building}` })),
  ];
  return { ...p, unseen, places, team, home: team ? undefined : (home ?? homes[0]) };
});

/** For pages of a landlord's team. Tenants go to their own first page. */
export const me = cache(async () => {
  const { team, home, ...p } = await anyone();
  if (!team) redirect('/');
  return { ...p, ...team, runs: team.role !== 'caretaker', owns: team.role === 'owner' };
});

/** For pages and actions only managers and owners may use. The database checks again. */
export async function manager() {
  const m = await me();
  if (!m.runs) redirect('/');
  return m;
}

/** For pages of a tenant: their home with its bills, meters, reports and files. */
export const tenant = cache(async () => {
  const p = await anyone();
  if (!p.home) redirect('/');
  return { ...p, my: check(await (await db()).rpc('my_home', { p_tenancy: p.home.id })) as MyHome };
});

export const buildings = cache(async () => {
  const m = await me();
  return check(
    await (
      await db()
    )
      .from('buildings')
      .select()
      .eq('account_id', m.account.id)
      .is('archived_at', null)
      .order('created_at'),
  ) as Building[];
});
export const homes = cache(
  async () => check(await (await db()).rpc('homes_now', { p_account: (await me()).account.id })) as HomeNow[],
);
export const todo = cache(
  async () => check(await (await db()).rpc('todo', { p_account: (await me()).account.id })) as Todo,
);

export async function building(id?: string) {
  const all = await buildings();
  if (!all.length) redirect((await me()).runs ? '/properties/new' : '/');
  const last = (await cookies()).get('building')?.value;
  return { all, now: all.find((b) => b.id === id) ?? all.find((b) => b.id === last) ?? all[0] };
}
