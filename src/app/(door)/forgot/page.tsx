import type { Metadata } from 'next';
import Link from '@/ui/link';
import { Forgot } from './forgot';
export const metadata: Metadata = { title: 'New password' };
export default function Page() {
  return (
    <>
      <Forgot />
      <p className="also">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </>
  );
}
