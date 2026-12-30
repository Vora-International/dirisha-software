import Link from '@/ui/link';
import { notFound } from 'next/navigation';
import { cancelPaper } from '@/app/actions';
import { check, id as uuid } from '@/lib/act';
import { db } from '@/lib/db';
import { kes, moment, wa } from '@/lib/format';
import { message, openPaper } from '@/lib/papers';
import { me } from '@/lib/session';
import { Icon } from './icon';
import { Field, Form, Go, Print, Send, Sheet } from './kit';
import { Paper } from './paper';
/** The page a manager sees: the paper itself, and what can be done with it */
export async function PaperPage({
  kind,
  id,
  fresh,
  send,
}: {
  kind: 'bill' | 'receipt';
  id: string;
  fresh?: boolean;
  send?: boolean;
}) {
  const user = await me();
  if (!uuid.safeParse(id).success) notFound();
  const row = check(
    await (
      await db()
    )
      .from(kind === 'bill' ? 'bills' : 'payments')
      .select('id, token, sent_at, sent_to, void_at, void_why, tenancies(unit_id, phone, email)')
      .eq('id', id)
      .eq('account_id', user.account.id)
      .maybeSingle(),
  ) as unknown as {
    token: string;
    sent_at: string | null;
    sent_to: string | null;
    void_at: string | null;
    void_why: string | null;
    tenancies: { unit_id: string; phone: string; email: string };
  } | null;
  const p = row && (await openPaper(row.token));
  if (!row || !p) notFound();
  const t = row.tenancies,
    what = kind === 'bill' ? 'bill' : 'payment';
  return (
    <>
      <p className="back noprint">
        <Link href={`/home/${t.unit_id}`}>
          <Icon name="left" />
          Home {p.home}
        </Link>
      </p>
      <h1 className="hide">
        {kind === 'bill' ? 'Bill' : 'Receipt'} for home {p.home}
      </h1>
      {fresh ? (
        <section className="card lamp-card noprint">
          <i className="lamp" />
          <div>
            <h2>{Number(p.owed) <= 0 ? `Home ${p.home} is paid` : `Payment saved for home ${p.home}`}</h2>
            <p className="num">{Number(p.owed) > 0 ? `${kes(p.owed)} is left to pay.` : 'Nothing is left to pay.'}</p>
          </div>
        </section>
      ) : null}
      {user.runs && !row.void_at ? (
        <div className="row acts noprint">
          {t.email ? (
            <Send
              kind={kind}
              ids={[id]}
              label={row.sent_at ? 'Send again' : 'Send by email'}
              now={send && !row.sent_at}
            />
          ) : null}
          {t.phone ? (
            <Go
              href={`https://wa.me/${wa(t.phone)}?text=${encodeURIComponent(message(p, row.token))}`}
              kind={t.email ? 'quiet' : ''}
              icon="phone"
              out
            >
              WhatsApp
            </Go>
          ) : null}
          <Go href={`/p/${row.token}/pdf`} kind="quiet" icon="file" out>
            PDF
          </Go>
          <Print />
        </div>
      ) : null}
      {row.sent_at && !fresh ? (
        <p className="soft noprint">
          Sent {moment(row.sent_at)}
          {row.sent_to ? ` to ${row.sent_to}` : ''}
        </p>
      ) : !t.email && user.runs && !row.void_at ? (
        <p className="soft noprint">Add an email for this tenant to send it from here.</p>
      ) : null}
      {row.void_at ? (
        <p className="bad noprint">
          Cancelled {moment(row.void_at)}: {row.void_why}
        </p>
      ) : null}
      <Paper p={p} />
      {user.runs && !row.void_at ? (
        <div className="row noprint">
          <Sheet label={`Cancel this ${what}`} title={`Cancel this ${what}?`}>
            <Form action={cancelPaper} label={`Cancel the ${what}`} kind="danger">
              <p className="soft">
                It stays in the history, marked as cancelled.{' '}
                {kind === 'bill'
                  ? 'Then you can make a new one for the same month.'
                  : 'The amount goes back to what the tenant owes.'}
              </p>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="kind" value={kind} />
              <Field
                label="Why?"
                name="why"
                placeholder={kind === 'bill' ? 'Wrong water reading' : 'Entered twice'}
                required
              />
            </Form>
          </Sheet>
        </div>
      ) : null}
    </>
  );
}
