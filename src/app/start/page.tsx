import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { acceptInvite, openAccount } from '@/app/actions';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { person } from '@/lib/session';
import { Field, Form } from '@/ui/kit';
import { SignOut } from '@/ui/sign-out';
import { Logo } from '@/ui/logo';
export const metadata: Metadata = { title: 'Start' };
export default async function Start() {
  if (!(await person())) redirect('/sign-in');
  const s = await db(),
    invites = check(await s.rpc('my_invites')) as { id: string; account: string; role: string }[];
  const { count } = await s.from('members').select('*', { count: 'exact', head: true });
  return (
    <main className="narrow start">
      <Logo />
      {invites.map((i) => (
        <section className="card" key={i.id}>
          <h2>{i.account} invites you</h2>
          <p>You will help as {i.role === 'manager' ? 'a manager' : 'a caretaker'}.</p>
          <Form action={acceptInvite} label="Accept">
            <input type="hidden" name="invite" value={i.id} />
            <Field label="Your name" name="name" autoComplete="name" required />
          </Form>
        </section>
      ))}
      <section>
        {invites.length ? (
          <h2 className="gap">Or start with your own building</h2>
        ) : (
          <>
            <h1>Let’s set up your homes</h1>
            <p className="soft">Two short steps. These details go on your bills, so tenants know who they come from.</p>
          </>
        )}
        <Form action={openAccount} label="Go on">
          <Field
            label="Name on your bills"
            name="name"
            placeholder="Jacaranda Homes"
            required
            hint="Your own name or your business"
          />
          <Field label="Your name" name="contact" autoComplete="name" placeholder="Peter Njoroge" required />
          <Field
            label="Phone tenants can call"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="0712 345 678"
            required
          />
        </Form>
      </section>
      <p className="also">{count ? <a href="/">Back to my homes</a> : <SignOut />}</p>
    </main>
  );
}
