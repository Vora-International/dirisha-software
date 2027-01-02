import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import {
  closeAccount,
  invite,
  saveAccount,
  saveMember,
  setTheme,
  switchAccount,
  takeBackInvite,
} from '@/actions/account';
import { newPassword } from '@/actions/door';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { shortDay, initials } from '@/lib/format';
import { pushKeys } from '@/lib/push';
import { anyone, buildings, me, type Role } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Choice, Field, Form, Row, Sheet } from '@/ui/kit';
import { Icon } from '@/ui/icon';
import { Legal } from '@/ui/legal';
import { NotifyMe } from '@/ui/notify-me';
import { SignOut } from '@/ui/sign-out';
import { Tills } from '@/ui/tills';
import { TwoStep } from '@/ui/two-step';
export const metadata: Metadata = { title: 'Settings' };
const ROLE = { owner: 'Owner', manager: 'Manager', caretaker: 'Caretaker' } as const;
const KINDS: Record<'run' | 'care' | 'tenant', [string, string][]> = {
  run: [
    ['proof', 'Payments to confirm'],
    ['late', 'Who is late'],
    ['issue', 'Repairs'],
    ['move', 'Moving out and deposits'],
    ['reading', 'Meters are read'],
    ['tenant', 'A tenant joined'],
  ],
  care: [
    ['meter', 'Meter day'],
    ['issue', 'Repairs'],
    ['move', 'Homes to check'],
  ],
  tenant: [
    ['bill', 'New bills'],
    ['reminder', 'Payment reminders'],
    ['receipt', 'Receipts'],
    ['issue', 'Repairs'],
    ['move', 'Moving out'],
    ['file', 'New files'],
  ],
};

async function Team() {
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
  const staff = m.owns && (await s.rpc('is_staff')).data === true;
  return (
    <>
      <section className="card">
        <h2>People</h2>
        {team.map((p) =>
          m.owns ? (
            <Sheet
              key={p.user_id}
              label={p.name}
              title={p.name}
              face={
                <>
                  <span>
                    <strong>
                      {p.name}
                      {p.user_id === m.id ? ' (you)' : ''}
                    </strong>
                    <small>{p.email}</small>
                  </span>
                  <b>{ROLE[p.role]}</b>
                </>
              }
            >
              <Form action={saveMember} label="Save">
                <input type="hidden" name="user" value={p.user_id} />
                <Choice label="What they can do" name="role" defaultValue={p.role}>
                  <option value="owner">Owner: everything</option>
                  <option value="manager">Manager: homes, bills and payments</option>
                  <option value="caretaker">Caretaker: meters, repairs, checks. No money</option>
                  <option value="remove">Remove from the account</option>
                </Choice>
              </Form>
            </Sheet>
          ) : (
            <Row
              key={p.user_id}
              title={p.name + (p.user_id === m.id ? ' (you)' : '')}
              sub={p.email}
              end={ROLE[p.role]}
            />
          ),
        )}
        {asked.map((i) => (
          <Row
            key={i.id}
            title={i.email}
            sub={`Invited as ${ROLE[i.role].toLowerCase()}, open until ${shortDay(i.expires_at)}`}
            end={
              <Form action={takeBackInvite} label="Take back" kind="mini">
                <input type="hidden" name="id" value={i.id} />
              </Form>
            }
          />
        ))}
        {m.owns ? (
          <div className="btns">
            <Sheet label="Invite someone" title="Invite someone" icon="plus">
              <Form action={invite} label="Send invitation">
                <Field label="Their email" name="email" type="email" required />
                <Choice label="What they can do" name="role" defaultValue="caretaker">
                  <option value="caretaker">Caretaker: meters, repairs, checks. No money</option>
                  <option value="manager">Manager: homes, bills and payments</option>
                </Choice>
              </Form>
            </Sheet>
          </div>
        ) : null}
      </section>
      {m.runs ? (
        <section className="card">
          <h2>How tenants pay you</h2>
          {all.map((b) => (
            <Row
              key={b.id}
              href={`/properties/${b.id}/edit`}
              title={b.name}
              end={
                b.pay_number
                  ? `${{ paybill: 'Paybill', till: 'Till', phone: 'Phone', '': '' }[b.pay_kind]} ${b.pay_number}`
                  : 'Not set'
              }
            />
          ))}
          {all.length ? null : <p className="none">Add a property first.</p>}
          <Row href="/history" icon="table" title="History" sub="Who changed what, and when" />
          {m.owns ? (
            <div className="btns">
              <Sheet label="Name and contact" title="On your bills" icon="edit">
                <Form action={saveAccount} label="Save">
                  <Field label="Name on your bills" name="name" defaultValue={m.account.name} required />
                  <Field label="Contact person" name="contact_name" defaultValue={m.account.contact_name} required />
                  <Field
                    label="Phone tenants can call"
                    name="phone"
                    type="tel"
                    defaultValue={m.account.phone}
                    required
                  />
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
            </div>
          ) : null}
        </section>
      ) : null}
      {m.owns ? <Tills account={m.account.id} all={all} /> : null}
      {m.owns ? (
        <section className="card">
          <h2>Your data</h2>
          <a className="row" href="/settings/copy" download>
            <i className="pic">
              <Icon name="save" />
            </i>
            <span>
              <strong>Take a copy</strong>
              <small>Homes, tenants, bills and payments in one Excel file</small>
            </span>
          </a>
          {staff ? <Row href="/early" icon="key" title="Early access" sub="Which landlords may join" /> : null}
        </section>
      ) : null}
      {m.owns ? (
        <Sheet label="Close this account" title="Close this account?" kind="linkbtn">
          <Form action={closeAccount} label="Delete everything" kind="danger">
            <p>
              This deletes every property, tenant, bill and payment of {m.account.name} for good. Nobody can bring it
              back. <a href="/settings/copy">Take a copy first.</a>
            </p>
            <Field label={`Type ${m.account.name} to go on`} name="name" required />
          </Form>
        </Sheet>
      ) : null}
    </>
  );
}

export default async function Settings() {
  const p = await anyone(),
    name = p.team?.name ?? p.home!.name,
    theme = (await cookies()).get('theme')?.value ?? 'light',
    pref = (await (await db()).from('prefs').select('off, mail').eq('user_id', p.id).maybeSingle()).data as {
      off: string[];
      mail: boolean;
    } | null,
    role = p.team ? (p.team.role === 'caretaker' ? 'care' : 'run') : 'tenant';
  return (
    <>
      <Bar title="Settings" back={role === 'tenant' ? '/my-home' : undefined} />
      <div className="cols">
        <div>
          <section className="card">
            <div className="bh">
              <i className="rb face">{initials(name)}</i>
              <span>
                <h2>{name}</h2>
                <small>
                  {p.team
                    ? `${ROLE[p.team.role]}, ${p.team.account.name}`
                    : `Home ${p.home!.label}, ${p.home!.building}`}
                  <br />
                  {p.email}
                </small>
              </span>
            </div>
            {p.places.length > 1 ? (
              <form action={switchAccount} className="form gap">
                <Choice label="Switch to" name="account" defaultValue={p.team?.account.id ?? p.home!.id}>
                  {p.places.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Choice>
                <button className="btn quiet">Switch</button>
              </form>
            ) : null}
            <div className="rows">
              <Sheet
                label="Password"
                title="New password"
                face={
                  <>
                    <span>
                      <strong>Password</strong>
                    </span>
                    <Icon name="right" />
                  </>
                }
              >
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
              <TwoStep on={!!p.code} />
              <SignOut />
            </div>
          </section>
          <section className="card">
            <h2>Colours</h2>
            <form action={setTheme} className="looks">
              {(
                [
                  ['light', 'Light'],
                  ['dark', 'Dark'],
                  ['auto', 'Same as phone'],
                ] as const
              ).map(([id, n]) => (
                <button key={id} name="theme" value={id} aria-pressed={theme === id}>
                  <i className={'mini ' + id} aria-hidden="true">
                    <i />
                    <i />
                  </i>
                  {n}
                </button>
              ))}
            </form>
          </section>
          <section className="card">
            <h2>Alerts</h2>
            <NotifyMe
              kinds={KINDS[role]}
              off={pref?.off ?? []}
              mail={pref?.mail ?? true}
              pushKey={pushKeys().publicKey}
            />
          </section>
        </div>
        <div>{p.team ? <Team /> : null}</div>
      </div>
      <Legal tenant={role === 'tenant'} />
    </>
  );
}
