import 'server-only';

// Texts to tenants. WhatsApp first when it is set up, because it costs less and shows who it is from. SMS when WhatsApp
// is not set up or did not take it. Without keys nothing is sent and the settings do not offer it. See docs/launch.md
const AT = () => process.env.AT_KEY && process.env.AT_USER,
  WA = () => process.env.WA_TOKEN && process.env.WA_PHONE;
export const canText = () => !!(AT() || WA());

/** 0712 345 678, 712345678 and +254 712 345 678 are the same phone. Anything else is not texted */
export const e164 = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(d)) return '254' + d.slice(1);
  if (/^[17]\d{8}$/.test(d)) return '254' + d;
  if (/^254[17]\d{8}$/.test(d)) return d;
  return phone.trim().startsWith('+') && d.length >= 10 && d.length <= 15 ? d : null;
};
type Text = { to: string; from: string; title: string; body: string; href: string };
const plain = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

export async function text(t: Text) {
  const to = e164(t.to);
  if (!to) return false;
  return (WA() ? await whatsapp({ ...t, to }) : false) || (AT() ? await sms({ ...t, to }) : false);
}

async function whatsapp(t: Text) {
  // A template that Meta approved: "Message from {{1}}. {{2}}. {{3}} See it here: {{4}} Thank you."
  const words = [t.from, t.title, t.body, t.href].map((x) => ({ type: 'text', text: plain(x) || '-' }));
  return ask(
    'whatsapp',
    `${process.env.WA_URL || 'https://graph.facebook.com/v24.0'}/${process.env.WA_PHONE}/messages`,
    {
      headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: t.to,
        type: 'template',
        template: {
          name: process.env.WA_TEMPLATE || 'dirisha_notice',
          language: { code: process.env.WA_LANGUAGE || 'en' },
          components: [{ type: 'body', parameters: words }],
        },
      }),
    },
  ).then((r) => !!r);
}

async function sms(t: Text) {
  const r = (await ask('sms', `${process.env.AT_URL || 'https://api.africastalking.com'}/version1/messaging`, {
    headers: {
      apiKey: process.env.AT_KEY!,
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      username: process.env.AT_USER!,
      to: '+' + t.to,
      message: plain([`${t.from}: ${t.title}.`, t.body, t.href].filter(Boolean).join(' ')),
      ...(process.env.AT_FROM ? { from: process.env.AT_FROM } : {}),
    }).toString(),
  })) as { SMSMessageData?: { Recipients?: { statusCode: number }[] } } | null;
  const code = r?.SMSMessageData?.Recipients?.[0]?.statusCode;
  if (r && !(code && code >= 100 && code <= 102)) console.error('sms', code ?? 'nobody');
  return !!code && code >= 100 && code <= 102;
}

/** One question to a message service. The log says what failed, never who it was for */
async function ask(what: string, url: string, init: RequestInit) {
  try {
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(10000), ...init });
    if (!r.ok) return (console.error(what, r.status), null);
    return (await r.json()) as unknown;
  } catch (e) {
    console.error(what, e instanceof Error ? e.name : 'error');
    return null;
  }
}
