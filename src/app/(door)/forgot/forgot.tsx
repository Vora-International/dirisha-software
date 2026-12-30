'use client';
import { forgot } from '@/actions/door';
import { Field, Form } from '@/ui/kit';
export const Forgot = () => (
  <>
    <h1>Choose a new password</h1>
    <Form
      action={forgot}
      label="Send me a link"
      done={(s) => (
        <div className="sent">
          <i className="lamp" />
          <h2>Check your email</h2>
          <p>If {s?.ok} has an account, a link is on its way. It works once, for one hour.</p>
        </div>
      )}
    >
      <Field label="Email" name="email" type="email" autoComplete="username" required />
    </Form>
  </>
);
