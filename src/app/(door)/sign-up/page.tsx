import type { Metadata } from 'next';
import Link from '@/ui/link';
import { SignUp } from './sign-up';
export const metadata: Metadata = { title: 'Create an account' };
export default async function Page({ searchParams }: PageProps<'/sign-up'>) {
  const { email } = await searchParams;
  return (
    <>
      <SignUp email={typeof email === 'string' ? email.slice(0, 160) : ''} />
      <p className="also">
        <span>
          Already have an account? <Link href="/sign-in">Sign in</Link>
        </span>
      </p>
    </>
  );
}
