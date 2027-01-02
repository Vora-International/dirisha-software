import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { person } from '@/lib/session';
import { SignInForm } from './sign-in';
export const metadata: Metadata = { title: 'Sign in' };
export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  if (await person()) redirect('/');
  const { next } = await searchParams;
  return <SignInForm next={typeof next === 'string' ? next : ''} />;
}
