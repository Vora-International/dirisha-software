import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { kes } from '@/lib/format';
import { openPaper, title } from '@/lib/papers';
import { Go, Print } from '@/ui/kit';
import { Paper } from '@/ui/paper';
export const metadata: Metadata = { title: 'Your paper', referrer: 'no-referrer' };
/** What a tenant opens from the message. No account needed: the long link is the key to this one paper */
export default async function Open({ params }: PageProps<'/p/[token]'>) {
  const { token } = await params,
    p = await openPaper(token);
  if (!p) notFound();
  const owed = Number(p.owed);
  return (
    <main className="narrow wide-paper">
      <header className="noprint">
        <h1>{title(p)}</h1>
        <p className="soft">
          {p.paper.void_at
            ? `This ${p.kind} was cancelled.`
            : p.kind === 'bill'
              ? owed <= 0
                ? 'Paid. Thank you.'
                : `${kes(owed)} is still to pay for home ${p.home} today.`
              : `Thank you, ${p.paper.tenant_name.split(' ')[0]}.`}
        </p>
      </header>
      <Paper p={p} />
      <div className="btns noprint">
        <Go href={`/p/${token}/pdf`} icon="file" out>
          Save as PDF
        </Go>
        <Print />
      </div>
      <p className="soft noprint">
        Questions? Call {p.account.name} on{' '}
        <a href={`tel:${p.account.phone.replace(/[^\d+]/g, '')}`}>{p.account.phone}</a>.
      </p>
    </main>
  );
}
