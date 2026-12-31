import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { twoStep } from '@/actions/door';
import { asking } from '@/lib/session';
import { Form } from '@/ui/kit';
import { SignOut } from '@/ui/sign-out';
export const metadata: Metadata = { title: 'Your code' };
export default async function Page({ searchParams }: PageProps<'/two-step'>) {
  const p = await asking(),
    { next } = await searchParams;
  if (!p) redirect('/sign-in');
  if (!p.wait) redirect('/');
  return (
    <>
      <h1>Your code</h1>
      <p>Open the code app on your phone and type the 6 numbers for Dirisha.</p>
      <Form action={twoStep} label="Go on" kind="y">
        {typeof next === 'string' ? <input type="hidden" name="next" value={next.slice(0, 200)} /> : null}
        <input
          className="code num"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Code"
          placeholder="000000"
          maxLength={7}
          autoFocus
          required
        />
      </Form>
      <div className="also">
        <span>Lost your phone? Write to dirisha@vorainternational.com from this email address.</span>
        <SignOut />
      </div>
    </>
  );
}
