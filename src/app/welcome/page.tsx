import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { person } from '@/lib/session';
import { Go } from '@/ui/kit';
import Link from '@/ui/link';
import { Logo } from '@/ui/logo';
export const metadata: Metadata = { title: { absolute: 'Dirisha. Rent, all in the open' } };
const WHO = [
  ['Landlord or landlady', 'Every home, every shilling, every month. Confirm payments with one tap.'],
  ['Caretaker', 'Read the meters, also without internet. Fix repairs. Check homes before people move.'],
  ['Tenant', 'Your bill, your receipts and your meters. Pay in parts or months ahead.'],
];
export default async function Welcome() {
  if (await person()) redirect('/');
  return (
    <main>
      <div className="wel">
        <Logo />
        <h1>Rent, all in the open</h1>
        <p>For landlords, caretakers and tenants.</p>
        <div className="btns">
          <Go href="/sign-up" kind="y">
            Create account
          </Go>
          <Go href="/sign-in" kind="quiet">
            Sign in
          </Go>
        </div>
      </div>
      <div className="front">
        <header>
          <Logo />
          <Go href="/sign-in" kind="s">
            Sign in
          </Go>
          <Go href="/sign-up" kind="s solid">
            Create account
          </Go>
        </header>
        <div className="fh">
          <div>
            <h1>Rent, all in the open</h1>
            <p>
              See who has paid, who has not, and what every home used. Your caretaker and your tenants see their part
              too.
            </p>
            <div className="btns">
              <Go href="/sign-up" kind="y">
                Create account
              </Go>
              <Go href="/sign-in" kind="quiet">
                Sign in
              </Go>
            </div>
          </div>
          <div className="shots">
            <img
              src="/img/laptop.webp"
              alt="The first page of a landlord on a laptop, with sample homes"
              width={1360}
              height={850}
            />
            <img
              src="/img/phone.webp"
              alt="The first page of a tenant on a phone, with a sample home"
              width={390}
              height={800}
            />
          </div>
        </div>
        <div className="f3">
          {WHO.map(([name, text]) => (
            <Link key={name} href="/sign-up">
              <h2>{name}</h2>
              <p>{text}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
