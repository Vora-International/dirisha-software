import { db } from '@/lib/db';
/** A meter photo. The database decides whether this person may see it */
export async function GET(_: Request, { params }: RouteContext<'/photo/[id]'>) {
  const { id } = await params,
    s = await db(),
    no = new Response('Not found', { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return no;
  const { data: photo } = await s.rpc('photo_path', { p_reading: id });
  if (typeof photo !== 'string') return no;
  const f = await s.storage.from('meters').download(photo);
  if (f.error) return no;
  return new Response(f.data, {
    headers: {
      'Content-Type': photo.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    },
  });
}
