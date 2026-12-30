import 'server-only';
import { headers } from 'next/headers';
import { Said } from './act';
import { allow } from './db';

export const ip = async () => {
  const h = await headers();
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
};
/** Lets something happen only so often. Counted in the database, so it holds across servers */
export async function slow(what: string, who: string, max: number, seconds: number) {
  if (!(await allow(`${what}:${who}`, max, seconds)))
    throw new Said('Too many tries. Please wait a few minutes and try again.');
}
