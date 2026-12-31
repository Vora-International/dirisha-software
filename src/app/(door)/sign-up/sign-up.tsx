'use client';
import { signUp } from '@/actions/door';
import { EARLY, SITE as site } from '@/lib/site';
import { Check, Field, Form } from '@/ui/kit';
export const SignUp = ({ email }: { email: string }) => (
  <>
    <h1>Create your account</h1>
    {email ? (
      <p>You are invited. Choose a password and you are in.</p>
    ) : (
      <p>
        For people who were invited. Use the email address your landlord has. New landlords can{' '}
        <a href={EARLY}>ask for early access</a>.
      </p>
    )}
    <Form
      action={signUp}
      label="Create account"
      kind="y"
      done={(s) => (
        <div className="sent">
          <i className="lamp" />
          <h2>Check your email</h2>
          <p>We sent a message to {s?.ok}. Tap the button in it and you are in.</p>
          <p className="soft">Nothing there after a few minutes? Look in spam, or load this page and try again.</p>
        </div>
      )}
    >
      <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={email} required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        hint="At least 10 letters or numbers"
      />
      <Check
        name="agree"
        required
        label={
          <>
            I agree to the{' '}
            <a href={site + '/terms'} target="_blank" rel="noopener">
              terms
            </a>{' '}
            and have read the{' '}
            <a href={site + '/privacy'} target="_blank" rel="noopener">
              privacy page
            </a>
            .
          </>
        }
      />
    </Form>
  </>
);
