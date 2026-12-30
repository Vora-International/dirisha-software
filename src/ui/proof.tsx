import { answerProof } from '@/actions/money';
import { kes, num, shortDay } from '@/lib/format';
import { HOW } from '@/lib/papers';
import type { Todo } from '@/lib/types';
import { Field, Form, Money, Row, Sheet } from './kit';

/** The number the money went to, when the message names one that is not the landlord's own */
const wrongNumber = (message: string, own: string) => {
  const m = /(?:till|paybill|business|account|to)\s*(?:number|no\.?)?\s*:?\s*(\d{5,7})\b/i.exec(message)?.[1];
  return m && own && m !== own.replace(/\D/g, '') ? m : null;
};
/** A tenant says they paid. The landlord compares it with their own phone or bank, and confirms */
export function Proof({ p }: { p: Todo['proofs'][number] }) {
  const other = wrongNumber(p.message, p.pay_number),
    file = p.file ? `/file?p=${encodeURIComponent(p.file)}` : '';
  return (
    <article className="card">
      <small>
        Payment, home {p.label}, {p.building}
      </small>
      <p className="big num gap">
        <sup>KSh</sup>
        {num(p.amount)}
      </p>
      <Row
        title={p.tenant}
        sub={
          p.months
            ? `${p.months} ${p.months === 1 ? 'month' : 'months'} ahead`
            : p.owed > p.amount
              ? `A part of ${num(p.owed)}`
              : undefined
        }
        end={shortDay(p.paid_on)}
      />
      <Row
        title={HOW[p.method as keyof typeof HOW]}
        sub={p.reference ? 'Code' : undefined}
        end={p.reference || undefined}
      />
      {p.message ? <p className="note">{p.message}</p> : null}
      {file ? (
        file.endsWith('.pdf') ? (
          <p className="note">
            <a href={file}>Open the PDF they sent</a>
          </p>
        ) : (
          <a href={file} target="_blank">
            <img className="thumb" src={file} alt="Screenshot from the tenant" loading="lazy" />
          </a>
        )
      ) : null}
      {other ? (
        <p className="bad gap" role="alert">
          Careful: this went to {other}, not to your number {p.pay_number}.
        </p>
      ) : null}
      <div className="btns">
        <Sheet label="Not received" title="Not received?">
          <Form action={answerProof} label="Tell the tenant" kind="danger">
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="yes" value="0" />
            <Field
              label="Why?"
              name="why"
              placeholder="It is not on my phone yet"
              hint="The tenant reads this"
              required
              maxLength={200}
            />
          </Form>
        </Sheet>
        <Sheet label="Confirm" title="Did the money arrive?" kind="y">
          <Form action={answerProof} label="Yes, it arrived" kind="y">
            <p>
              Look at your own M-Pesa or bank first. A screenshot can be changed. The tenant gets the receipt at once.
            </p>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="yes" value="1" />
            <Money
              label="Amount that arrived"
              name="amount"
              defaultValue={p.amount}
              required
              hint={`They wrote ${kes(p.amount)}`}
            />
          </Form>
        </Sheet>
      </div>
    </article>
  );
}
