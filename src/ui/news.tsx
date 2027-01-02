import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { moment } from '@/lib/format';
import { anyone } from '@/lib/session';
import { Row } from './kit';
import { Seen } from './seen';
const ICON: Record<string, string> = {
  proof: 'money',
  receipt: 'money',
  bill: 'file',
  reminder: 'bell',
  late: 'warn',
  issue: 'tool',
  move: 'out',
  reading: 'gauge',
  meter: 'gauge',
  tenant: 'person',
  file: 'file',
};
/** What happened, newest first */
export async function News({ quiet }: { quiet?: boolean }) {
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
      {(
        [
          ['New', l.filter((n) => !n.seen_at)],
          ['Earlier', l.filter((n) => n.seen_at)],
        ] as const
      ).map(([name, some]) =>
        some.length ? (
          <section className="card news" key={name}>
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
      {l.length || quiet ? null : (
        <div className="card empty-state">
          <h2>All quiet</h2>
          <p>Payments, repairs and reminders show up here.</p>
        </div>
      )}
      {l.some((n) => !n.seen_at) ? <Seen /> : null}
    </>
  );
}
