import { setIssue } from '@/actions/money';
import { moment } from '@/lib/format';
import { ISSUE, type Issue as I } from '@/lib/types';
import { Field, Form, Sheet } from './kit';

const STATE = { sent: 'New', seen: 'Seen', done: 'Fixed' } as const;
/** A report from a home, for the team: see it, then fix it. The tenant hears both */
export const Issue = ({ i }: { i: I }) => (
  <article className="card">
    <div className="hh">
      <small>
        {ISSUE[i.kind]}, home {i.label}, {i.building}
      </small>
      <span className={'tag ' + i.state}>{STATE[i.state]}</span>
    </div>
    <h2 className="gap h3">{i.body}</h2>
    <small>
      {i.by}, {moment(i.at)}
    </small>
    {i.file ? (
      <a href={`/file?p=${encodeURIComponent(i.file)}`} target="_blank">
        <img
          className="thumb"
          src={`/file?p=${encodeURIComponent(i.file)}`}
          alt="Photo of the problem"
          loading="lazy"
        />
      </a>
    ) : null}
    {i.note ? <p className="note">{i.note}</p> : null}
    {i.state !== 'done' ? (
      <div className="btns">
        {i.state === 'sent' ? (
          <Form action={setIssue} label="I have seen it" kind="quiet">
            <input type="hidden" name="id" value={i.id} />
            <input type="hidden" name="state" value="seen" />
          </Form>
        ) : null}
        <Sheet label="It is fixed" title="It is fixed" kind={i.state === 'sent' ? 'quiet' : ''}>
          <Form action={setIssue} label="Mark as fixed">
            <input type="hidden" name="id" value={i.id} />
            <input type="hidden" name="state" value="done" />
            <Field
              label="What was done?"
              name="note"
              placeholder="New washer in the tap"
              hint="The tenant reads this. You can leave it empty."
              maxLength={300}
            />
          </Form>
        </Sheet>
      </div>
    ) : null}
  </article>
);
