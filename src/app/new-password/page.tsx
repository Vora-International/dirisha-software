import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { newPassword } from '@/actions/door';
import { person } from '@/lib/session';
import { Field, Form } from '@/ui/kit';
import { Logo } from '@/ui/logo';
export const metadata: Metadata = { title: 'New password' };
export default async function Page() {
  if (!(await person())) redirect('/sign-in');
  return (
    <main className="narrow on-bg">
      <Logo />
      <h1>Your new password</h1>
      <Form action={newPassword} label="Save and go on">
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          hint="At least 10 letters or numbers"
        />
      </Form>
    </main>
  );
}
