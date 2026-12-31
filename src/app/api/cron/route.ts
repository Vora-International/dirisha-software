import { asServer } from '@/lib/db';
import { deliver } from '@/lib/notify';

export const maxDuration = 60;
/** Every morning at eight in Nairobi (vercel.json). The database says each reminder once, so a second call sends nothing */
export async function GET(q: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && q.headers.get('authorization') !== `Bearer ${secret}`)
    return new Response('Not allowed', { status: 401 });
  // Without a secret anybody can call this. It says nothing twice, but it must not wake people at night
  const hour = new Date(Date.now() + 3 * 3600e3).getUTCHours();
  if (!secret && (hour < 7 || hour > 19)) return new Response('Not now', { status: 403 });
  const { error } = await asServer().rpc('morning');
  if (error) {
    console.error('morning', error.message);
    return new Response('Failed', { status: 500 });
  }
  while ((await deliver()) === 100);
  return new Response('Good morning', { headers: { 'Cache-Control': 'no-store' } });
}
