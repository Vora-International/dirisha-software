import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { num, shortDay } from '@/lib/format';
import { statement } from '@/lib/statement';
import { Bar } from '@/ui/bar';
import { Icon } from '@/ui/icon';
import Link from '@/ui/link';
import { tenantOf } from './tenant';
export const metadata: Metadata = { title: 'Report of one tenant' };
/** One tenant, month by month: what was billed, what came in, and when. As a page, a PDF and an Excel file */
export default async function Page({ params, searchParams }: PageProps<'/home/[id]/report'>) {
  const { id } = await params,
    q = (await searchParams).t,
    x = await tenantOf(id, typeof q === 'string' ? q : null);
  if (!x) notFound();
  const s = statement(x.t),
    file = (as: string) => `/home/${id}/report/file?as=${as}&t=${x.t.id}`;
  return (
    <>
      <Bar title={x.t.name} sub={`Home ${x.label}, ${x.building}`} back={`/home/${id}`} />
      {x.all.length > 1 ? (
        <div className="chips noprint">
          {x.all.map((o) => (
            <Link key={o.id} href={`/home/${id}/report?t=${o.id}`} aria-current={o.id === x.t.id ? 'page' : undefined}>
              {o.name}
            </Link>
          ))}
        </div>
      ) : null}
      <div className="kpis">
        <div>
          <small>Billed</small>
          <strong className="num">{num(s.billed)}</strong>
          <small>Since {shortDay(x.t.start_date)}</small>
        </div>
        <div>
          <small>Paid</small>
          <strong className="num grn">{num(s.paid)}</strong>
          <small>{s.ahead ? `${num(s.ahead)} ahead` : `${s.lines.filter((l) => !l.left).length} settled`}</small>
        </div>
        <div>
          <small>Left</small>
          <strong className={'num ' + (s.left ? 'red' : 'grn')}>{num(s.left)}</strong>
          <small>{s.left ? 'Still to pay' : 'All paid'}</small>
        </div>
      </div>
      <div className="btns noprint">
        <a className="btn y" href={file('pdf')}>
          <Icon name="save" />
          <span>PDF</span>
        </a>
        <a className="btn quiet" href={file('xlsx')}>
          <Icon name="table" />
          <span>Excel file</span>
        </a>
      </div>
      <section className="card gap">
        <h2>Every month</h2>
        <div className="scroll" tabIndex={0} role="region" aria-label="Every month">
          <table className="months">
            <thead>
              <tr>
                <th>Month</th>
                <th>Bill</th>
                <th>Paid</th>
                <th>Left</th>
                <th>Paid on</th>
              </tr>
            </thead>
            <tbody>
              {[...s.lines].reverse().map((l) => (
                <tr key={l.name}>
                  <td>{l.name}</td>
                  <td className="num">{num(l.total)}</td>
                  <td className="num">{num(l.paid)}</td>
                  <td className={'num ' + (l.left ? (l.paid ? 'half' : 'red') : 'grn')}>{num(l.left)}</td>
                  <td className="num">{l.on ? shortDay(l.on) : 'Not paid'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {s.lines.length ? null : <p className="none">The first bill starts this list.</p>}
      </section>
    </>
  );
}
