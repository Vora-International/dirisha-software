import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/app/(door)/sign-in/sign-in';
import { env } from '@/lib/env';
import { EARLY } from '@/lib/site';
import { person } from '@/lib/session';
import { Go } from '@/ui/kit';
import { Logo } from '@/ui/logo';
const title = 'Dirisha. Know who has paid the rent',
  description =
    'Rent, water and electricity on one bill, for landlords in Kenya. See who has paid, send receipts and keep every home in one place.';
export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(env.app),
  title: { absolute: title },
  description,
  robots: { index: true, follow: true },
  alternates: { canonical: '/welcome' },
  openGraph: {
    type: 'website',
    siteName: 'Dirisha',
    locale: 'en_KE',
    url: '/welcome',
    title,
    description,
    images: [{ url: '/share.jpg', width: 1200, height: 630, alt: 'A block of flats at dusk with its lights on' }],
  },
  twitter: { card: 'summary_large_image' },
});
/** On a phone the building fills the screen. On a computer the login stands beside it */
export default async function Welcome() {
  if (await person()) redirect('/');
  return (
    <main className="hi">
      <section className="hi-in">
        <Logo />
        <div>
          <h1>Know who has paid the rent</h1>
          <p>For landlords, caretakers and tenants.</p>
          <div className="btns phone">
            <Go href="/sign-in" kind="y">
              Sign in
            </Go>
            <a className="btn quiet" href={EARLY}>
              Get early access
            </a>
          </div>
          <div className="desk on-bg">
            <SignInForm />
          </div>
        </div>
      </section>
      <section className="hi-pic desk" aria-hidden="true">
        <p>
          The light is on
          <br />
          where the rent is in.
        </p>
      </section>
    </main>
  );
}
