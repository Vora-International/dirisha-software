import 'server-only';
import { createECDH, hkdfSync } from 'node:crypto';
import { sendNotification } from 'web-push';
import { env } from './env';

// Push services want a key pair. It is worked out from the server's own secret, so there is no extra key to keep or to lose
let keys: { publicKey: string; privateKey: string } | null = null;
export function pushKeys() {
  if (keys) return keys;
  const d = Buffer.from(hkdfSync('sha256', env.secret, 'dirisha', 'web push key pair v1', 32)),
    e = createECDH('prime256v1');
  e.setPrivateKey(d);
  return (keys = { publicKey: e.getPublicKey('base64url'), privateKey: d.toString('base64url') });
}
export type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
/** Sends one push. "gone" means this phone took back its permission */
export async function push(sub: Sub, body: object): Promise<'sent' | 'gone' | 'failed'> {
  try {
    await sendNotification(sub, JSON.stringify(body), {
      TTL: 86400,
      urgency: 'normal',
      timeout: 8000,
      vapidDetails: { subject: 'mailto:dirisha@vorainternational.com', ...pushKeys() },
    });
    return 'sent';
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return 'gone';
    console.error('push', code ?? 'error');
    return 'failed';
  }
}
