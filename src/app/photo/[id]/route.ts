import { db } from '@/lib/db';
/** A meter photo. The database decides whether this person may see it */
export async function GET(_: Request, { params }: RouteContext<'/photo/[id]'>) {
  const { id } = await params,
    s = await db(),
    no = new Response('Not found', { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return no;
  const { data } = await s.from('readings').select('photo').eq('id', id).maybeSingle();
  if (!data?.photo) return no;
  const f = await s.storage.from('meters').download(data.photo);
  if (f.error) return no;
  return new Response(f.data, {
    headers: {
      'Content-Type': data.photo.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    },
  });
}
