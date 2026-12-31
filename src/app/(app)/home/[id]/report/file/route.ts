import { today } from '@/lib/format';
import { fileName, statementSheet } from '@/lib/statement';
import { statementPdf } from '@/lib/statement-pdf';
import { xlsx } from '@/lib/xlsx';
import { tenantOf } from '../tenant';

/** The report of one tenant as a file that carries their name and their home */
export async function GET(q: Request, { params }: RouteContext<'/home/[id]/report/file'>) {
  const u = new URL(q.url).searchParams,
    as = u.get('as') === 'xlsx' ? 'xlsx' : 'pdf',
    x = await tenantOf((await params).id, u.get('t'));
  if (!x) return new Response('Not found', { status: 404 });
  const home = `Home ${x.label}, ${x.building}`,
    name = fileName(x.t.name, x.label, today()) + '.' + as,
    body =
      as === 'pdf'
        ? await statementPdf({ t: x.t, home, account: x.account, today: today() })
        : xlsx(statementSheet(x.t.name, home, x.t));
  return new Response(Buffer.from(body), {
    headers: {
      'Content-Type':
        as === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
