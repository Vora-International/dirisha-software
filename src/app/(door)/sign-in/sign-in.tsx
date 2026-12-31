import { signIn } from '@/actions/door';
import { EARLY } from '@/lib/site';
import { Field, Form } from '@/ui/kit';
import Link from '@/ui/link';

/** Email and password. Whoever has no account yet is led to early access */
export const SignInForm = ({ next = '' }: { next?: string }) => (
  <>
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
      <Link href="/forgot">Forgot your password?</Link>
    </p>
    <a className="early" href={EARLY}>
      <span>
        <b>No account yet?</b>
        Ask for early access
      </span>
      <svg
        className="ico"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </a>
  </>
);
