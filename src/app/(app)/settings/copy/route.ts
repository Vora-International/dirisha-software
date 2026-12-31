import { copyName, everything } from '@/lib/copy';
import { slow } from '@/lib/guard';
import { me } from '@/lib/session';

/** The owner's copy of everything, as Excel */
export async function GET() {
  const m = await me();
  if (!m.owns) return new Response('Not found', { status: 404 });
  await slow('copy', m.account.id, 10, 3600);
  const name = copyName(m.account.name);
  return new Response(new Uint8Array(await everything(m.account.id)), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name.replace(/[^ -~]/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
