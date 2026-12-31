import type { Metadata } from 'next';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { moment } from '@/lib/format';
import { anyone } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Row } from '@/ui/kit';
import { Seen } from './seen';
export const metadata: Metadata = { title: 'Notices' };
const ICON: Record<string, string> = {
  proof: 'money',
  receipt: 'money',
  bill: 'file',
  reminder: 'bell',
  late: 'warn',
  issue: 'warn',
  move: 'out',
  reading: 'meter',
  meter: 'meter',
  tenant: 'user',
  file: 'file',
};
export default async function Page() {
  const p = await anyone(),
    l = check(
      await (
        await db()
      )
        .from('notices')
        .select('id, kind, title, body, href, at, seen_at')
        .eq('user_id', p.id)
        .order('at', { ascending: false })
        .limit(60),
    ) as { id: string; kind: string; title: string; body: string; href: string; at: string; seen_at: string | null }[];
  return (
    <>
      <Bar title="Notices" back="/" />
      {(
        [
          ['New', l.filter((n) => !n.seen_at)],
          ['Earlier', l.filter((n) => n.seen_at)],
        ] as const
      ).map(([name, some]) =>
        some.length ? (
          <section className="card slim news" key={name}>
            <h2>{name}</h2>
            {some.map((n) => (
              <Row
                key={n.id}
                href={n.href}
                icon={ICON[n.kind] ?? 'bell'}
                title={n.title}
                sub={
                  <>
                    {n.body}
                    <time dateTime={n.at}>{moment(n.at)}</time>
                  </>
                }
              />
            ))}
          </section>
        ) : null,
      )}
      {l.length ? null : (
        <div className="card slim">
          <p className="none">Nothing new. Payments, repairs and reminders show up here.</p>
        </div>
      )}
      {l.some((n) => !n.seen_at) ? <Seen /> : null}
    </>
  );
}
