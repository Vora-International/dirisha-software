import 'server-only';
import { after } from 'next/server';
import { asServer } from './db';
import { env } from './env';
import { letter, mail } from './mail';
import { push, type Sub } from './push';
import { text } from './text';

type Notice = {
  id: string;
  title: string;
  body: string;
  href: string;
  mail: string | null;
  tenant: boolean;
  login: boolean;
  account: { name: string; phone: string; email: string };
  paper: string | null;
  text?: string | null;
  home?: string | null;
  subs: Sub[];
};
/** Sends every notice that waits, to phones and by email. The database hands out each one once */
export async function deliver() {
  const { data, error } = await asServer().rpc('take_notices');
  if (error) return void console.error('notices', error.message);
  const list = data as Notice[];
  for (let i = 0; i < list.length; i += 10)
    await Promise.all(
      list.slice(i, i + 10).flatMap((n) => {
        // A tenant without a login gets the page of their bill, which needs none
        const href = n.tenant && !n.login ? (n.paper ? `${env.app}/p/${n.paper}` : '') : env.app + n.href;
        return [
          ...n.subs.map(async (s) => {
            const r = await push(s, { title: n.title, body: n.body, href: n.href, tag: n.id });
            if (r === 'gone') await asServer().rpc('drop_push', { p_endpoint: s.endpoint });
          }),
          n.text
            ? text({
                to: n.text,
                from: n.account.name,
                title: n.home ? `Home ${n.home}: ${n.title}` : n.title,
                body: n.body,
                // the page of the bill opens without a login, which most phones that get texts do not have
                href: n.paper ? `${env.app}/p/${n.paper}` : '',
              })
            : null,
          n.mail
            ? mail({
                to: n.mail,
                fromName: n.tenant ? n.account.name : 'Dirisha',
                replyTo: n.tenant ? n.account.email : undefined,
                subject: n.title,
                text: [n.title, n.body, href, n.tenant ? `${n.account.name}, ${n.account.phone}` : '']
                  .filter(Boolean)
                  .join('\n\n'),
                html: letter({
                  from: n.tenant ? n.account.name : undefined,
                  title: n.title,
                  lines: n.body ? [n.body] : [],
                  button: href ? { label: 'Open', href } : undefined,
                  foot: n.tenant
                    ? `${n.account.name}, ${n.account.phone}. Reply to this email to reach them.`
                    : 'You can switch these emails off in the settings.',
                }),
              }).then((sent) => (sent ? null : asServer().rpc('notice_failed', { p_id: n.id })))
            : null,
        ];
      }),
    );
  return list.length;
}
/** After the answer is on its way to the person, so that nobody waits for an email */
export const deliverSoon = () =>
  after(async () => {
    try {
      while ((await deliver()) === 100);
    } catch (e) {
      console.error('deliver', e instanceof Error ? e.message : e);
    }
  });
