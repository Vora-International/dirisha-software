import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';

export type State = { error?: string; ok?: string } | null;

/** Turns a database answer into words a person can act on. Anything unexpected stays in the log, not on the screen. */
export function check<T>({
  data,
  error,
}: {
  data: T;
  error: { message: string; code?: string } | null;
}): NonNullable<T> {
  if (!error) return data as NonNullable<T>;
  if (error.code === 'P0001' || (error.code === '42501' && error.message.startsWith('You do not')))
    throw new Said(error.message);
  if (error.code === '42501' && error.message.includes('confirm your email')) throw new Said(error.message);
  if (error.code === '23505' && error.message.includes('units_label'))
    throw new Said('This building already has a home with that name.');
  if (error.code === '23505' && error.message.includes('invites')) throw new Said('This person is already invited.');
  if (error.code === '23505' && error.message.includes('one_tenant_now'))
    throw new Said('This home already has a tenant.');
  if (error.code === '42501') throw new Said('You do not have access to do this.');
  console.error('database', error.code, error.message);
  throw new Said('That did not save. Please check it and try again.');
}
/** A message meant for the person using the app */
export class Said extends Error {}

export async function say(work: () => Promise<State | void>): Promise<State> {
  try {
    return (await work()) ?? { ok: 'Saved' };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof Said) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    console.error('action', e instanceof Error ? e.message : e);
    return { error: 'Something went wrong on our side. Nothing was saved. Please try again.' };
  }
}

const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim() : v);
export const text = (name: string, min = 2, max = 80) =>
  z.preprocess(
    clean,
    z.string(`Please add ${name}.`).min(min, `Please add ${name}.`).max(max, `Please shorten ${name}.`),
  );
export const maybe = (max = 200) => z.preprocess((v) => clean(v ?? ''), z.string().max(max, 'That text is too long.'));
export const email = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
  z.email('Please check the email address.').max(160, 'Please check the email address.'),
);
export const maybeEmail = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''),
  z.union([z.literal(''), z.email('Please check the email address.').max(160)], 'Please check the email address.'),
);
export const phone = z.preprocess(
  clean,
  z
    .string('Please add a phone number.')
    .regex(/^\+?[0-9 ()-]{9,20}$/, 'Please check the phone number, such as 0712 345 678.'),
);
export const maybePhone = z.preprocess(
  (v) => clean(v ?? ''),
  z.string().regex(/^(\+?[0-9 ()-]{9,20})?$/, 'Please check the phone number, such as 0712 345 678.'),
);
export const money = (name: string, min = 0) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? (v.trim() === '' ? undefined : Number(v.replace(/[,\s]/g, ''))) : v),
    z.number(`Please add ${name} as a number.`).min(min, `Please check ${name}.`).max(1e8, `Please check ${name}.`),
  );
export const maybeMoney = (name: string, min = 0) =>
  z.preprocess(
    (v) => (v == null || (typeof v === 'string' && v.trim() === '') ? null : Number(String(v).replace(/[,\s]/g, ''))),
    z.number(`Please check ${name}.`).min(min, `Please check ${name}.`).max(1e8, `Please check ${name}.`).nullable(),
  );
export const whole = (name: string, min: number, max: number) =>
  z.coerce
    .number(`Please check ${name}.`)
    .int(`Please check ${name}.`)
    .min(min, `Please check ${name}.`)
    .max(max, `Please check ${name}.`);
export const date = (name: string) =>
  z.string(`Please add ${name}.`).regex(/^20\d\d-\d\d-\d\d$/, `Please add ${name}.`);
export const id = z.uuid('That was not found.');
export const read = <T extends z.ZodRawShape>(f: FormData, shape: T) => z.object(shape).parse(Object.fromEntries(f));
