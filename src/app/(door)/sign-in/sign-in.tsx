import { signIn } from '@/actions/door';
import { EARLY } from '@/lib/site';
import { Field, Form } from '@/ui/kit';
import Link from '@/ui/link';

/** Email and password. Whoever has no account yet is led to early access */
export const SignInForm = ({ next = '' }: { next?: string }) => (
  <>
    <h1>Know who has paid the rent</h1>
    <p>Sign in with your email.</p>
    <Form action={signIn} label="Sign in" kind="y">
      <input type="hidden" name="next" value={next} />
      <Field
        label="Email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        placeholder="you@example.com"
        required
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
    </Form>
    <p className="also">
      <span>
        No account yet?{' '}
        <a className="early" href={EARLY}>
          Ask for early access
        </a>
      </span>
      <Link href="/forgot">Forgot your password?</Link>
    </p>
  </>
);
