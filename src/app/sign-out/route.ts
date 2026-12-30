import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/db';
// Signing out also clears what this phone kept for working without internet
export async function POST(q: NextRequest) {
  if (
    q.headers.get('origin') &&
    new URL(q.headers.get('origin')!).host !== (q.headers.get('x-forwarded-host') ?? q.headers.get('host'))
  )
    return new NextResponse(null, { status: 403 });
  await (await db()).auth.signOut({ scope: 'local' });
  const r = new NextResponse(null, {
    status: 303,
    headers: { Location: '/sign-in', 'Clear-Site-Data': '"cache", "storage"' },
  });
  r.cookies.delete('account');
  r.cookies.delete('building');
  return r;
}
/** Opening the address by hand signs nobody out: another website could make a browser do that */
export const GET = () => new NextResponse(null, { status: 303, headers: { Location: '/settings' } });
