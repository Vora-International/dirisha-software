import { asServer } from '@/lib/db';
import { deliver } from '@/lib/notify';

export const maxDuration = 60;
/** Every morning at eight in Nairobi (vercel.json). The database says each reminder once, so a second call sends nothing */
export async function GET(q: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && q.headers.get('authorization') !== `Bearer ${secret}`)
    return new Response('Not allowed', { status: 401 });
  const { error } = await asServer().rpc('morning');
  if (error) {
    console.error('morning', error.message);
    return new Response('Failed', { status: 500 });
  }
  while ((await deliver()) === 100);
  return new Response('Good morning', { headers: { 'Cache-Control': 'no-store' } });
}
