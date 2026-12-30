import { settleMove, stopMove } from '@/actions/tenants';
import { day, kes, num } from '@/lib/format';
import type { Todo } from '@/lib/types';
import { CheckHome } from './check-home';
import { Field, Form, Row, Sheet } from './kit';

/** Somebody moves out: the home is checked first, then the deposit is settled */
export const Move = ({ m, money }: { m: Todo['moves'][number]; money: boolean }) => (
  <article className="card">
    <div className="hh">
      <small>
        Moving out, home {m.label}, {m.building}
      </small>
      {m.state === 'checked' ? <span className="tag done">Checked</span> : <span className="tag sent">To check</span>}
    </div>
    <h2 className="gap">{m.tenant}</h2>
    <p>
      Leaves on {day(m.leave_on)}
      {m.why ? `. ${m.why}` : ''}
    </p>
    {m.items.map((d, i) => (
      <Row
        key={i}
        title={d.what}
        sub={
          d.file ? (
            <a href={`/file?p=${encodeURIComponent(d.file)}`} target="_blank">
              Photo
            </a>
          ) : (
            'Damage'
          )
        }
        end={num(d.amount)}
      />
    ))}
    {m.note ? <p className="note">{m.note}</p> : null}
    {money && m.held != null ? (
      <>
        <Row title="Deposit you hold" end={num(m.held)} />
        {m.damage ? <Row title="Damage" end={'−' + num(m.damage)} /> : null}
        {m.owed ? (
          <Row
            title={m.owed > 0 ? 'Unpaid bills' : 'Paid ahead'}
            end={(m.owed > 0 ? '−' : '+') + num(Math.abs(m.owed))}
          />
        ) : null}
        <Row title={<b>To give back</b>} end={<b>{num(m.given!)}</b>} />
        {m.owed! + m.damage! > m.held ? (
          <p className="bad">{kes(m.owed! + m.damage! - m.held)} is still to pay after the deposit.</p>
        ) : null}
      </>
    ) : null}
    <div className="btns">
      <CheckHome id={m.id} unit={m.unit} had={m.items} note={m.note} done={m.state === 'checked'} />
      {money && m.state === 'checked' ? (
        <Sheet label="Agree and close" title="Settle the deposit" kind="y">
          <Form action={settleMove} label={m.given ? `I gave back ${kes(m.given)}` : 'Close it'}>
            <p>
              {m.tenant} leaves home {m.label} on {day(m.leave_on)}.{' '}
              {m.kept ? `${kes(m.kept)} of the deposit pays what is open. ` : ''}
              {m.given ? `Send ${kes(m.given)} to the tenant first, then close it here. ` : ''}This cannot be undone.
            </p>
            <input type="hidden" name="id" value={m.id} />
            {m.given ? <Field label="M-Pesa code or note" name="ref" maxLength={60} hint="The tenant sees it" /> : null}
          </Form>
        </Sheet>
      ) : null}
    </div>
    {money ? (
      <Sheet label="They stay after all" title="They stay after all?" kind="linkbtn">
        <Form action={stopMove} label="Stop moving out" kind="quiet">
          <p>Nothing changes for the home. They can ask again at any time.</p>
          <input type="hidden" name="id" value={m.id} />
        </Form>
      </Sheet>
    ) : null}
  </article>
);
