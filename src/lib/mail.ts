import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';

// Zoho keeps free and paid mailboxes on different servers, in two regions. The first one that accepts us is remembered
const HOSTS = ['smtp.zoho.com', 'smtppro.zoho.com', 'smtp.zoho.eu', 'smtppro.zoho.eu'];
let line_: Promise<Transporter> | null = null;
export const FROM = () => process.env.SMTP_USER || 'dirisha@vorainternational.com';

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const line = (s: string) => s.replace(/[\r\n"<>]+/g, ' ').trim();

type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  fromName?: string;
  replyTo?: string;
  files?: { filename: string; content: Buffer }[];
};
/** Sends one email. Returns false when it could not be sent; the reason goes to the log without personal details. */
export async function mail(m: Mail): Promise<boolean> {
  const pass = process.env.SMTP_PASS;
  if (!pass) {
    console.error('mail SMTP_PASS is not set');
    return false;
  }
  const t = await (line_ ??= connect(pass)).catch((e) => {
    line_ = null;
    console.error('mail', e.message);
    return null;
  });
  if (!t) return false;
  try {
    await t.sendMail({
      from: { name: line(m.fromName ?? 'Dirisha'), address: FROM() },
      to: m.to,
      replyTo: m.replyTo,
      subject: line(m.subject),
      text: m.text,
      html: m.html,
      attachments: m.files,
    });
    return true;
  } catch (e) {
    line_ = null;
    console.error('mail', (e as { code?: string }).code ?? 'error');
    return false;
  }
}
/** One open line to the mail server, shared by every email, so that only the first one waits for it */
async function connect(pass: string) {
  let last = 'error';
  for (const host of process.env.SMTP_HOST ? [process.env.SMTP_HOST] : HOSTS) {
    const t = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT) || 465,
      secure: true,
      pool: true,
      maxConnections: 3,
      auth: { user: FROM(), pass },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    try {
      await t.verify();
      return t;
    } catch (e) {
      last = (e as { code?: string }).code ?? 'error';
      t.close();
    }
  }
  throw new Error(last);
}

/** The look of every email: who it is from, one clear line, the facts, one button. Tables, because email programs need them. */
export function letter(o: {
  from?: string;
  title: string;
  lines: string[];
  button?: { label: string; href: string };
  extra?: string;
  foot?: string;
}) {
  const p = (s: string) => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5;color:#33383d">${s}</p>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(o.title)}</title></head><body style="margin:0;background:#fff;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"><div style="display:none;max-height:0;overflow:hidden">${esc(o.lines[0] ?? '')}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:36px 22px 44px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:500px;text-align:left"><tr><td>${o.from ? `<p style="margin:0 0 34px;padding:0 0 16px;border-bottom:1px solid #111;font-size:18px;line-height:1.3;font-weight:600;color:#111;letter-spacing:-.01em">${esc(o.from)}</p>` : ''}<h1 style="margin:0 0 16px;font-size:34px;line-height:1.1;letter-spacing:-.03em;font-weight:600;color:#111">${esc(o.title)}</h1>${o.lines.map((l) => p(esc(l))).join('')}${o.extra ?? ''}${o.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td style="background:#111;border-radius:99px"><a href="${esc(o.button.href)}" style="display:inline-block;color:#fff;text-decoration:none;font-size:17px;font-weight:600;padding:15px 28px">${esc(o.button.label)}</a></td></tr></table>` : ''}${o.foot ? `<p style="margin:38px 0 0;padding:16px 0 0;border-top:1px solid #dfe5e8;font-size:14px;line-height:1.5;color:#5f6870">${esc(o.foot)}</p>` : ''}</td></tr></table></td></tr></table></body></html>`;
}
