import { openPaper } from '@/lib/papers';
import { pdf } from '@/lib/pdf';
import { paperNo } from '@/lib/format';
export async function GET(_: Request, { params }: RouteContext<'/p/[token]/pdf'>) {
  const p = await openPaper((await params).token);
  if (!p) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(await pdf(p)), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${paperNo(p.kind, p.paper.number)}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
