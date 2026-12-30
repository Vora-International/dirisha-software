import type { Metadata } from 'next';
import { moment } from '@/lib/format';
import { anyone, buildings, homes, tenant, todo } from '@/lib/session';
import { ISSUE } from '@/lib/types';
import { Bar } from '@/ui/bar';
import { Issue } from '@/ui/issue';
import { NewIssue } from '@/ui/new-issue';
export const metadata: Metadata = { title: 'Repairs' };
export default async function Page({ searchParams }: PageProps<'/issues'>) {
  const q = await searchParams,
    p = await anyone(),
    open = q.new === '1';
  if (p.home) {
    const { my } = await tenant();
    return (
      <>
        <Bar title="Repairs" sub="Something broken, or a complaint" />
        {my.ended ? null : <NewIssue homes={[{ id: my.unit, name: my.label }]} open={open} />}
        <div className="cols gap">
          {my.issues.map((i) => (
            <article className="card" key={i.id}>
              <small>
                {ISSUE[i.kind]}, {moment(i.at)}
              </small>
              <h2 className="gap h3">{i.body}</h2>
              <ol className="steps">
                <li className="d">You sent it</li>
                <li className={i.state !== 'sent' ? 'd' : ''}>Your caretaker or landlord has seen it</li>
                <li className={i.state === 'done' ? 'd' : ''}>Fixed{i.done_at ? `, ${moment(i.done_at)}` : ''}</li>
              </ol>
              {i.note ? <p className="note">{i.note}</p> : null}
              {i.file ? (
                <img className="thumb" src={`/file?p=${encodeURIComponent(i.file)}`} alt="Your photo" loading="lazy" />
              ) : null}
            </article>
          ))}
          {my.issues.length ? null : (
            <div className="card">
              <p className="none">You have not reported anything.</p>
            </div>
          )}
        </div>
      </>
    );
  }
  const [t, l, all] = await Promise.all([todo(), homes(), buildings()]),
    now = t.issues.filter((i) => i.state !== 'done');
  return (
    <>
      <Bar title="Repairs" sub={now.length ? `${now.length} open` : 'Nothing is broken'} />
      {l.length ? (
        <NewIssue
          homes={l.map((h) => ({
            id: h.id,
            name: `${all.length > 1 ? all.find((b) => b.id === h.building)?.name + ', ' : ''}${h.label}${h.tenant ? ', ' + h.tenant : ''}`,
          }))}
          chosen={typeof q.u === 'string' ? q.u : undefined}
          open={open}
        />
      ) : null}
      <div className="cols gap">
        {t.issues.map((i) => (
          <Issue key={i.id} i={i} />
        ))}
        {t.issues.length ? null : (
          <div className="card">
            <p className="none">Reports from tenants show up here.</p>
          </div>
        )}
      </div>
    </>
  );
}
