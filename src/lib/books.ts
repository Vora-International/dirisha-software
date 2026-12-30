import 'server-only';
import { check } from './act';
import { db } from './db';
import { step, today } from './format';
import type { Books } from './report';
import { manager } from './session';

/** The books of an account for some months, both ends included. Next month's bills are often made early, so they count too */
export async function books(from: string, to = step(today().slice(0, 7), 1)): Promise<Books> {
  const m = await manager();
  return check(
    await (await db()).rpc('books', { p_account: m.account.id, p_from: from + '-01', p_to: to + '-01' }),
  ) as Books;
}
/** The last month that has bills. This is what "now" means for money */
export const latest = (k: Books) => k.bills.at(-1)?.m ?? k.today.slice(0, 7);
