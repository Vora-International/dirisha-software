import { connectTill, dropTill, setTexts } from '@/actions/launch';
import { db } from '@/lib/db';
import { shortDay } from '@/lib/format';
import type { Building } from '@/lib/session';
import { canText } from '@/lib/text';
import { Field, Form, Sheet } from './kit';

type Till = { id: string; number: string; live_at: string | null; last_at: string | null };
/** The owner connects the number tenants pay to. Nothing shows until the database knows about tills */
export async function Tills({ account, all }: { account: string; all: Building[] }) {
  const s = await db(),
    { data, error } = await s.from('tills').select('id, number, live_at, last_at').eq('account_id', account);
  if (error) return null;
  const tills = data as Till[],
    numbers = [
      ...new Set(
        all
          .filter((b) => b.pay_kind === 'paybill' || b.pay_kind === 'till')
          .map((b) => b.pay_number.replace(/\D/g, ''))
          .filter((n) => /^\d{5,8}$/.test(n)),
      ),
    ],
    texts = canText() ? (await s.from('accounts').select('texts').eq('id', account).maybeSingle()).data : null;
  return (
    <>
      <section className="card">
        <h2>M-Pesa that confirms itself</h2>
        {numbers.length ? null : <p>Put your paybill or till on a property first.</p>}
        {numbers.map((n) => {
          const t = tills.find((x) => x.number === n && x.live_at),
            names = all.filter((b) => b.pay_number.replace(/\D/g, '') === n).map((b) => b.name);
          return (
            <Sheet
              key={n}
              label={n}
              title={t ? `${n} is connected` : `Connect ${n}`}
              face={
                <>
                  <span>
                    <strong className="num">{n}</strong>
                    <small>{t?.last_at ? `Last payment ${shortDay(t.last_at)}` : names.join(', ')}</small>
                  </span>
                  <b>
                    <span className={'tag ' + (t ? 'done' : 'part')}>{t ? 'On' : 'Connect'}</span>
                  </b>
                </>
              }
            >
              {t ? (
                <Form action={dropTill} label="Disconnect" kind="danger">
                  <p>Payments show up here by themselves. After you disconnect, you confirm each one by hand again.</p>
                  <input type="hidden" name="id" value={t.id} />
                </Form>
              ) : (
                <Form action={connectTill} label="Connect" kind="y">
                  <p>
                    Sign in at{' '}
                    <a href="https://developer.safaricom.co.ke" target="_blank" rel="noopener noreferrer">
                      developer.safaricom.co.ke
                    </a>
                    , open your live app for {n} and copy its two keys. We use them once and never keep them.
                  </p>
                  <input type="hidden" name="number" value={n} />
                  <Field label="Consumer key" name="key" autoComplete="off" spellCheck={false} required />
                  <Field label="Consumer secret" name="secret" type="password" autoComplete="off" required />
                </Form>
              )}
            </Sheet>
          );
        })}
      </section>
      {texts ? (
        <section className="card">
          <h2>Texts to tenants</h2>
          <p>Bills, reminders and receipts go to their phone too. At most six a month for each tenant.</p>
          <Form
            action={setTexts}
            label={texts.texts ? 'Turn off' : 'Turn on'}
            kind={texts.texts ? 'quiet' : 'y'}
            className="gap"
          >
            <input type="hidden" name="on" value={texts.texts ? '0' : '1'} />
          </Form>
        </section>
      ) : null}
    </>
  );
}
