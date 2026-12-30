import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { check, Said } from '@/lib/act';
import { db } from '@/lib/db';
import { person } from '@/lib/session';

const amount = z
  .string()
  .regex(/^\d{1,8}([.,]\d{1,2})?$/)
  .transform((s) => s.replace(',', '.'));
const Row = z.object({
  unit_id: z.uuid(),
  kind: z.enum(['water', 'power']),
  value: amount,
  old_end: amount.optional(),
  new_start: amount.optional(),
});
const Body = z.object({
  building: z.uuid(),
  period: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
  rows: z.array(Row).min(1).max(40),
});
const kindOf = (b: Buffer) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    ? 'jpeg'
    : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
      ? 'webp'
      : null;

/** Takes readings from the phone, some of them made hours ago without internet. Answers for each one. */
export async function POST(q: Request) {
  const no = (error: string, status: number) => Response.json({ error }, { status });
  const from = q.headers.get('origin');
  if (!from || new URL(from).host !== (q.headers.get('x-forwarded-host') ?? q.headers.get('host')))
    return no('Not allowed.', 403);
  if (!(await person())) return no('Please sign in again.', 401);
  if (Number(q.headers.get('content-length') ?? 0) > 4e6) return no('That is too much at once.', 413);
  try {
    const f = await q.formData(),
      b = Body.safeParse(JSON.parse(String(f.get('data'))));
    if (!b.success) return no('Please check the numbers.', 400);
    const s = await db(),
      g = await s.from('buildings').select('account_id').eq('id', b.data.building).maybeSingle();
    if (!g.data) return no('This building was not found.', 404);
    const rows = await Promise.all(
      b.data.rows.map(async (r, i) => {
        const p = f.get(`photo${i}`);
        if (!(p instanceof File) || p.size > 2e6) return r;
        const bytes = Buffer.from(await p.arrayBuffer()),
          kind = kindOf(bytes);
        if (!kind) return r; // looks inside the file, not at its name
        const path = `${g.data!.account_id}/${b.data.period}/${randomUUID()}.${kind === 'jpeg' ? 'jpg' : 'webp'}`;
        const up = await s.storage.from('meters').upload(path, bytes, { contentType: 'image/' + kind });
        if (up.error) {
          console.error('photo', up.error.message);
          return r;
        }
        return { ...r, photo: path };
      }),
    );
    return Response.json({
      rows: check(
        await s.rpc('save_readings', { p_building: b.data.building, p_period: b.data.period + '-01', p_rows: rows }),
      ),
    });
  } catch (e) {
    if (e instanceof Said) return no(e.message, 400);
    if (e instanceof SyntaxError) return no('Please check the numbers.', 400);
    console.error('readings', e instanceof Error ? e.message : e);
    return no('That did not save. Please try again.', 500);
  }
}
