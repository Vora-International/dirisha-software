'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import * as v from '@/lib/act';
import { read, Said, say, type State } from '@/lib/act';
import { db, loginLink } from '@/lib/db';
import { env } from '@/lib/env';
import { ip, slow } from '@/lib/guard';
import { letter, mail } from '@/lib/mail';
import { person } from '@/lib/session';

const password = z
  .string('Please choose a password.')
  .min(10, 'Please use at least 10 letters or numbers.')
  .max(72, 'Please use at most 72 letters.');
const inside = (to: unknown) => (typeof to === 'string' && /^\/(?![/\\])[\w\-/]*$/.test(to) ? to : '/');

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
    if (error?.code === 'invalid_credentials')
      throw new Said('The email or the password is not right. No account yet? Ask for early access below.');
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
