import type { Metadata } from 'next';
import { confirm } from '@/actions/door';
import { Form } from '@/ui/kit';
export const metadata: Metadata = { title: 'Confirm', referrer: 'no-referrer' };
// A button, not an automatic visit: many email programs open links by themselves and would use the link up
export default async function Confirm({ searchParams }: PageProps<'/confirm'>) {
  const { t, k } = await searchParams,
    reset = k === 'recovery';
  return (
    <>
      <h1>{reset ? 'Ready for a new password' : 'Your email is right'}</h1>
      <p className="soft">{reset ? 'Tap to go on and choose it.' : 'One tap and you are in.'}</p>
      <Form action={confirm} label={reset ? 'Go on' : 'Open Dirisha'}>
        <input type="hidden" name="t" value={typeof t === 'string' ? t : ''} />
        <input type="hidden" name="k" value={typeof k === 'string' ? k : ''} />
      </Form>
    </>
  );
}
