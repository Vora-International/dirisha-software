import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { addGuest, dropGuest } from '@/actions/launch';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { shortDay } from '@/lib/format';
import { anyone } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Field, Form, Row } from '@/ui/kit';
export const metadata: Metadata = { title: 'Early access' };
type Guest = { email: string; name: string; at: string; joined: boolean; homes: number };
/** Only for the people who run Dirisha: who may open an account */
export default async function Early() {
  await anyone();
  const s = await db();
  if ((await s.rpc('is_staff')).data !== true) notFound();
  const l = check(await s.rpc('guests')) as Guest[];
  return (
    <>
      <Bar title="Early access" sub={l.length ? `${l.length} on the list` : 'The door is closed'} back="/settings" />
      <div className="cols">
        <section className="card">
          <h2>Let a landlord in</h2>
          <p>
            {l.length
              ? 'They get an email with a link. Tenants and caretakers need no place here, their landlord adds them.'
              : 'Nobody new can open an account. Add a landlord here and they get an email with a link.'}
          </p>
          <Form action={addGuest} label="Let them in" kind="y" className="gap">
            <Field label="Email" name="email" type="email" required />
            <Field label="Name" name="name" maxLength={80} />
          </Form>
        </section>
        <section className="card">
          <h2>On the list</h2>
          {l.map((g) => (
            <Row
              key={g.email}
              title={g.name || g.email}
              sub={[
                g.name ? g.email : '',
                g.joined ? `${g.homes} ${Number(g.homes) === 1 ? 'home' : 'homes'}` : `Since ${shortDay(g.at)}`,
              ]
                .filter(Boolean)
                .join(', ')}
              end={
                g.joined ? (
                  <span className="tag done">Joined</span>
                ) : (
                  <Form action={dropGuest} label="Take off" kind="mini">
                    <input type="hidden" name="email" value={g.email} />
                  </Form>
                )
              }
            />
          ))}
          {l.length ? null : <p className="none">Nobody yet.</p>}
        </section>
      </div>
    </>
  );
}
