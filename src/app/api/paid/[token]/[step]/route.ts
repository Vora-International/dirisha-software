import { asServer } from '@/lib/db';
import { deliverSoon } from '@/lib/notify';
import { readPaid } from '@/lib/till';

const yes = () => Response.json({ ResultCode: '0', ResultDesc: 'Accepted' });
/**
 * Safaricom calls this for every payment to a connected paybill or till. The token in the address is the key: only
 * Safaricom has it. "ask" comes before the money moves and is always answered with yes, "in" says that it moved.
 */
export async function POST(q: Request, { params }: RouteContext<'/api/paid/[token]/[step]'>) {
  const { token, step } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token) || (step !== 'ask' && step !== 'in'))
    return new Response('Not found', { status: 404 });
  if (step === 'ask') return yes();
  const body = await q.text();
  if (body.length > 5000) return new Response('Too long', { status: 413 });
  let paid: ReturnType<typeof readPaid> = null;
  try {
    paid = readPaid(JSON.parse(body));
  } catch {}
  if (!paid) return new Response('Not a payment', { status: 400 });
  const { data, error } = await asServer().rpc('money_in', { p_token: token, ...paid });
  if (error) {
    // Not taken: Safaricom may try again, and the tenant can still send the message as proof
    console.error('money in', error.code);
    return new Response('Try again', { status: 500 });
  }
  if (data === 'unknown') return new Response('Not found', { status: 404 });
  deliverSoon();
  return yes();
}
