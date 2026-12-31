import 'server-only';
import { Said } from './act';
import { env } from './env';

const HOST = () => process.env.DARAJA_URL || 'https://api.safaricom.co.ke';
/** The two addresses Safaricom calls. They may not contain the word M-Pesa, or Safaricom refuses them */
export const paidUrl = (token: string, step: 'ask' | 'in') => `${env.app}/api/paid/${token}/${step}`;

/** Tells Safaricom to report every payment of this number to us. The keys are used here once and are not kept anywhere */
export async function register(number: string, key: string, secret: string, token: string) {
  const ask = async (url: string, init: RequestInit) => {
    try {
      const r = await fetch(HOST() + url, { signal: AbortSignal.timeout(20000), cache: 'no-store', ...init });
      return { ok: r.ok, body: (await r.json().catch(() => ({}))) as Record<string, string> };
    } catch {
      throw new Said('Safaricom did not answer. Please try again in a few minutes.');
    }
  };
  const a = await ask('/oauth/v1/generate?grant_type=client_credentials', {
    headers: { Authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') },
  });
  if (!a.ok || !a.body.access_token) throw new Said('Safaricom does not know these keys. Please copy them again.');
  const b = await ask('/mpesa/c2b/v2/registerurl', {
    method: 'POST',
    headers: { Authorization: `Bearer ${a.body.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ShortCode: number,
      ResponseType: 'Completed',
      ConfirmationURL: paidUrl(token, 'in'),
      ValidationURL: paidUrl(token, 'ask'),
    }),
  });
  if (!b.ok) {
    const why = b.body.errorMessage ?? b.body.ResponseDescription ?? '';
    console.error('till', b.body.errorCode ?? 'refused');
    throw new Said(
      /already registered/i.test(why)
        ? 'This number already reports to another system. Ask Safaricom (apisupport@safaricom.co.ke) to clear its URLs, then try again.'
        : `Safaricom refused this number${why ? `: ${why.slice(0, 120)}` : ''}. Check that the keys belong to it and are for live use.`,
    );
  }
}

/** What Safaricom sends for one payment, checked. Null when it is not one */
export function readPaid(x: Record<string, unknown>) {
  const s = (k: string, max = 80) =>
      typeof x[k] === 'string' || typeof x[k] === 'number' ? String(x[k]).trim().slice(0, max) : '',
    amount = Number(s('TransAmount').replace(/,/g, '')),
    at = /^(20\d\d)(\d\d)(\d\d)\d{6}$/.exec(s('TransTime')),
    code = s('TransID', 40).toUpperCase();
  if (!/^[A-Z0-9]{6,40}$/.test(code) || !(amount > 0) || !s('BusinessShortCode')) return null;
  return {
    p_number: s('BusinessShortCode'),
    p_code: code,
    p_amount: amount,
    p_on: at ? `${at[1]}-${at[2]}-${at[3]}` : null,
    p_ref: s('BillRefNumber', 60),
    p_name: [s('FirstName', 40), s('MiddleName', 40), s('LastName', 40)].filter(Boolean).join(' '),
    p_phone: /^\+?\d{9,15}$/.test(s('MSISDN')) ? s('MSISDN') : '',
  };
}
