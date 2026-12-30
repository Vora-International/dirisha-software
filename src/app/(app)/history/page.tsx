import type { Metadata } from 'next';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { moment } from '@/lib/format';
import { manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Go, Row } from '@/ui/kit';
export const metadata: Metadata = { title: 'History' };
export default async function History({ searchParams }: PageProps<'/history'>) {
  const m = await manager(),
    page = Math.min(Math.max(Math.floor(Number((await searchParams).page)) || 1, 1), 500),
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
    <>
      <Bar title="History" sub="Who changed what, and when. Nobody can edit this list" back="/settings" />
      <div className="card slim">
        {list.slice(0, 50).map((e) => (
          <Row
            key={e.id}
            title={e.about || 'Account'}
            sub={`${e.what[0].toUpperCase() + e.what.slice(1)}, by ${e.who}`}
            end={<small>{moment(e.at)}</small>}
          />
        ))}
        {list.length ? null : <p className="none">Nothing yet.</p>}
      </div>
      <div className="btns slim">
        {page > 1 ? (
          <Go kind="quiet" href={`/history?page=${page - 1}`}>
            Newer
          </Go>
        ) : null}
        {list.length > 50 ? (
          <Go kind="quiet" href={`/history?page=${page + 1}`}>
            Older
          </Go>
        ) : null}
      </div>
    </>
  );
}
