import type { Metadata } from 'next';
import Link from '@/ui/link';
import {
  closeAccount,
  invite,
  newPassword,
  saveAccount,
  saveMember,
  switchAccount,
  takeBackInvite,
} from '@/app/actions';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { shortDay } from '@/lib/format';
import { buildings, me, type Role } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Choice, Field, Form, Go, Sheet } from '@/ui/kit';
import { SignOut } from '@/ui/sign-out';
export const metadata: Metadata = { title: 'Settings' };
const ROLE = { owner: 'Owner', manager: 'Manager', caretaker: 'Caretaker' } as const;
export default async function Settings() {
  const m = await me(),
    all = await buildings(),
    s = await db();
  const team = check(
    await s.from('members').select('user_id, role, name, email').eq('account_id', m.account.id).order('created_at'),
  ) as { user_id: string; role: Role; name: string; email: string }[];
  const asked = m.owns
    ? (check(
        await s
          .from('invites')
          .select('id, email, role, expires_at')
          .eq('account_id', m.account.id)
          .order('created_at'),
      ) as { id: string; email: string; role: Role; expires_at: string }[])
    : [];
  return (
    <div className="narrowin">
      <section className="head">
        <h1>Settings</h1>
        <p className="soft">
          {m.account.name}, {ROLE[m.role].toLowerCase()}
        </p>
      </section>
      {m.runs ? (
        <section>
          <h2 className="gap">Buildings</h2>
          <ul className="list">
            {all.map((b) => (
              <li key={b.id}>
                <Link href={`/buildings/${b.id}`}>
                  <span>
                    <strong>{b.name}</strong>
                    <small>{b.place || 'Prices, homes and how tenants pay'}</small>
                  </span>
                  <Icon name="right" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="row">
            <Go href="/buildings/new" kind="quiet" icon="plus">
              Add building
            </Go>
          </div>
        </section>
      ) : !all.length ? (
        <p className="soft">There is no building yet. The owner adds it.</p>
      ) : null}
      <section>
        <h2 className="gap">People</h2>
        <ul className="list">
          {team.map((p) => (
            <li key={p.user_id}>
              <div>
                <span>
                  <strong>
                    {p.name}
                    {p.user_id === m.id ? ' (you)' : ''}
                  </strong>
                  <small>{p.email}</small>
                </span>
                {m.owns ? (
                  <Sheet label={ROLE[p.role]} title={p.name} kind="row">
                    <Form action={saveMember} label="Save">
                      <input type="hidden" name="user" value={p.user_id} />
                      <Choice label="What they can do" name="role" defaultValue={p.role}>
                        <option value="owner">Owner: everything</option>
                        <option value="manager">Manager: homes, bills and payments</option>
                        <option value="caretaker">Caretaker: reads meters, sees the month</option>
                        <option value="remove">Remove from the account</option>
                      </Choice>
                    </Form>
                  </Sheet>
                ) : (
                  <b>{ROLE[p.role]}</b>
                )}
              </div>
            </li>
          ))}
          {asked.map((i) => (
            <li key={i.id}>
              <div>
                <span>
                  <strong>{i.email}</strong>
                  <small>
                    Invited as {ROLE[i.role].toLowerCase()}, open until {shortDay(i.expires_at)}
                  </small>
                </span>
                <Form action={takeBackInvite} label="Take back" kind="mini">
                  <input type="hidden" name="id" value={i.id} />
                </Form>
              </div>
            </li>
          ))}
        </ul>
        {m.owns ? (
          <div className="row">
            <Sheet label="Invite someone" title="Invite someone" icon="plus">
              <Form action={invite} label="Send invitation">
                <Field label="Their email" name="email" type="email" required />
                <Choice label="What they can do" name="role" defaultValue="caretaker">
                  <option value="caretaker">Caretaker: reads meters, sees the month</option>
                  <option value="manager">Manager: homes, bills and payments</option>
                </Choice>
              </Form>
            </Sheet>
          </div>
        ) : null}
      </section>
      <section>
        <h2 className="gap">Account</h2>
        <div className="row">
          {m.owns ? (
            <Sheet label="Name and contact" title="On your bills" icon="edit">
              <Form action={saveAccount} label="Save">
                <Field label="Name on your bills" name="name" defaultValue={m.account.name} required />
                <Field label="Contact person" name="contact_name" defaultValue={m.account.contact_name} required />
                <Field label="Phone tenants can call" name="phone" type="tel" defaultValue={m.account.phone} required />
                <Field
                  label="Email for answers"
                  name="email"
                  type="email"
                  defaultValue={m.account.email}
                  required
                  hint="When a tenant replies to a bill, it arrives here"
                />
              </Form>
            </Sheet>
          ) : null}
          <Sheet label="Change password" title="New password">
            <Form action={newPassword} label="Change password">
              <Field
                label="New password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
                hint="At least 10 letters or numbers. Other phones are signed out."
              />
            </Form>
          </Sheet>
          {m.runs ? (
            <Go href="/history" kind="quiet">
              History
            </Go>
          ) : null}
        </div>
        {m.all.length > 1 ? (
          <form action={switchAccount} className="form">
            <Choice label="Switch to" name="account" defaultValue={m.account.id}>
              {m.all.map((a) => (
                <option key={a.account.id} value={a.account.id}>
                  {a.account.name}
                </option>
              ))}
            </Choice>
            <button className="btn quiet">Switch</button>
          </form>
        ) : null}
      </section>
      <section className="last">
        <p className="soft">Signed in as {m.email}</p>
        <SignOut />
        {m.owns ? (
          <Sheet label="Close this account" title="Close this account?" kind="linkbtn">
            <Form action={closeAccount} label="Delete everything" kind="danger">
              <p className="soft">
                This deletes every building, tenant, bill and payment of {m.account.name} for good. Nobody can bring it
                back. <Link href="/reports">Take your records first.</Link>
              </p>
              <Field label={`Type ${m.account.name} to go on`} name="name" required />
            </Form>
          </Sheet>
        ) : null}
      </section>
    </div>
  );
}
