import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { acceptInvite, claimHome, openAccount } from '@/actions/account';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { person } from '@/lib/session';
import { Field, Form } from '@/ui/kit';
import Link from '@/ui/link';
import { Logo } from '@/ui/logo';
import { SignOut } from '@/ui/sign-out';
export const metadata: Metadata = { title: 'Start' };
/** The first visit. Whoever was invited, or whose landlord wrote their address, finds their place here */
export default async function Start() {
  if (!(await person())) redirect('/sign-in');
  const s = await db(),
    [invites, claims, me] = await Promise.all([
      s.rpc('my_invites').then((r) => check(r) as { id: string; account: string; role: string }[]),
      s.rpc('my_claims').then((r) => check(r) as { id: string; account: string; building: string; label: string }[]),
      s.rpc('who_am_i').then((r) => check(r) as { members: unknown[]; homes: unknown[] }),
    ]),
    known = me.members.length + me.homes.length > 0,
    asked = invites.length + claims.length > 0;
  const landlord = (
    <Form action={openAccount} label="Go on" kind={asked ? 'quiet' : 'y'}>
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
  );
  return (
    <main className="narrow on-bg">
      <Logo />
      {claims.map((c) => (
        <section className="card" key={c.id}>
          <h2>Is this your home?</h2>
          <p>
            Home {c.label}, {c.building}. {c.account} added you.
          </p>
          <Form action={claimHome} label="Yes, open my home" kind="y" className="gap">
            <input type="hidden" name="home" value={c.id} />
          </Form>
        </section>
      ))}
      {invites.map((i) => (
        <section className="card" key={i.id}>
          <h2>{i.account} invites you</h2>
          <p>You will help as {i.role === 'manager' ? 'a manager' : 'a caretaker'}.</p>
          <Form action={acceptInvite} label="Accept" kind="y" className="gap">
            <input type="hidden" name="invite" value={i.id} />
            <Field label="Your name" name="name" autoComplete="name" required />
          </Form>
        </section>
      ))}
      {asked ? (
        <details className="card">
          <summary>
            <span>
              <strong>I own homes myself</strong>
            </span>
          </summary>
          {landlord}
        </details>
      ) : (
        <>
          <h1>Let’s set up your homes</h1>
          <p>Two short steps. These details go on your bills, so tenants know who they come from.</p>
          {landlord}
          <p className="note">
            Are you a tenant or a caretaker? Ask your landlord to add this email address for you. Then load this page
            again, and your home is here.
          </p>
        </>
      )}
      <div className="also">{known ? <Link href="/">Back to my homes</Link> : <SignOut />}</div>
    </main>
  );
}
