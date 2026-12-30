import type { Metadata } from 'next';
import Link from '@/ui/link';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { moment } from '@/lib/format';
import { manager } from '@/lib/session';
import { Icon } from '@/ui/icon';
export const metadata: Metadata = { title: 'History' };
export default async function History({ searchParams }: PageProps<'/history'>) {
  const m = await manager(),
    page = Math.min(Math.max(Number((await searchParams).page) || 1, 1), 500),
    list = check(
      await (
        await db()
      )
        .from('events')
        .select('id, at, who, what, about')
        .eq('account_id', m.account.id)
        .order('id', { ascending: false })
        .range((page - 1) * 50, page * 50),
    ) as { id: number; at: string; who: string; what: string; about: string }[];
  return (
    <div className="narrowin">
      <p className="back">
        <Link href="/settings">
          <Icon name="left" />
          Settings
        </Link>
      </p>
      <section className="head">
        <h1>History</h1>
        <p className="soft">Who changed what, and when. Nobody can edit this list.</p>
      </section>
      <ul className="list">
        {list.slice(0, 50).map((e) => (
          <li key={e.id}>
            <div>
              <span>
                <strong>{e.about}</strong>
                <small>
                  {e.what[0].toUpperCase() + e.what.slice(1)}, by {e.who}
                </small>
              </span>
              <b className="when">{moment(e.at)}</b>
            </div>
          </li>
        ))}
      </ul>
      <div className="row">
        {page > 1 ? (
          <Link className="btn quiet" href={`/history?page=${page - 1}`}>
            Newer
          </Link>
        ) : null}
        {list.length > 50 ? (
          <Link className="btn quiet" href={`/history?page=${page + 1}`}>
            Older
          </Link>
        ) : null}
      </div>
    </div>
  );
}
