import type { Metadata } from 'next';
import Link from '@/ui/link';
import { redirect } from 'next/navigation';
import { signIn } from '@/actions/door';
import { person } from '@/lib/session';
import { Field, Form } from '@/ui/kit';
export const metadata: Metadata = { title: 'Sign in' };
export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  if (await person()) redirect('/');
  const { next } = await searchParams;
  return (
    <>
      <h1>Welcome back</h1>
      <p>Your homes are behind this door.</p>
      <Form action={signIn} label="Sign in" kind="y">
        <input type="hidden" name="next" value={typeof next === 'string' ? next : ''} />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      </Form>
      <p className="also">
        <Link href="/forgot">Forgot your password?</Link>
        <span>
          New here? <Link href="/sign-up">Create an account</Link>
        </span>
      </p>
    </>
  );
}
