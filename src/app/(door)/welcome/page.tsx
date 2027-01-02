import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/app/(door)/sign-in/sign-in';
import { env } from '@/lib/env';
import { person } from '@/lib/session';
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
    images: [{ url: '/share.jpg', width: 1200, height: 630, alt: 'A house where every window is lit' }],
  },
  twitter: { card: 'summary_large_image' },
});
/** The front door: what it is for, and the way in */
export default async function Welcome() {
  if (await person()) redirect('/');
  return <SignInForm />;
}
