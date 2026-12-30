import { db } from '@/lib/db';

/** A private file: a contract, a screenshot of a payment, a photo of a repair. The database decides who may open it */
export async function GET(q: Request) {
  const path = new URL(q.url).searchParams.get('p') ?? '';
  if (!/^[0-9a-f-]{36}\/(private|t|home)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(path))
    return new Response('Not found', { status: 404 });
  const { data, error } = await (await db()).storage.from('files').download(path);
  if (error || !data) return new Response('Not found', { status: 404 });
  const ext = path.split('.').pop()!;
  return new Response(data, {
    headers: {
      'Content-Type': { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' }[ext]!,
      'Content-Disposition': `${ext === 'pdf' ? 'attachment' : 'inline'}; filename="dirisha.${ext}"`,
      'Cache-Control': 'private, max-age=3600',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
