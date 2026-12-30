// A mail server and a push service for tests. They keep what arrives and show it at http://localhost:4464
import { createServer } from 'node:http';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { createECDH, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
const ece = createRequire(createRequire(import.meta.url).resolve('web-push'))('http_ece');
const got = [],
  pushed = [];
// The keys of a phone. What the app sends is only counted when it can be opened with them
const phone = createECDH('prime256v1'),
  auth = randomBytes(16);
phone.generateKeys();
const sub = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-phone',
  keys: { p256dh: phone.getPublicKey('base64url'), auth: auth.toString('base64url') },
};
let gone = false;
let down = false;
new SMTPServer({
  secure: true,
  onAuth: (a, _, cb) => (a.password === 'mail-test' && !down ? cb(null, { user: 1 }) : cb(new Error('no'))),
  onMailFrom: (_, x, cb) => cb(down ? new Error('no') : null),
  onData: (s, x, cb) =>
    simpleParser(s).then((m) => {
      got.push({
        to: x.envelope.rcptTo.map((r) => r.address),
        from: m.from.text,
        reply: m.replyTo?.text,
        subject: m.subject,
        text: m.text,
        html: m.html,
        files: m.attachments.map((f) => ({ name: f.filename, size: f.size, head: f.content.toString('latin1', 0, 5) })),
      });
      cb();
    }),
})
  .on('error', () => {})
  .listen(4465);
createServer(async (q, r) => {
  if (q.method === 'POST') {
    const c = [];
    for await (const x of q) c.push(x);
    if (gone) return r.writeHead(410).end();
    pushed.push({
      ...JSON.parse(ece.decrypt(Buffer.concat(c), { version: 'aes128gcm', privateKey: phone, authSecret: auth })),
      signed: /^vapid t=/.test(q.headers.authorization),
    });
    return r.writeHead(201).end();
  }
  if (q.url === '/phone') return r.end(JSON.stringify(sub));
  if (q.url === '/pushed') return r.end(JSON.stringify(pushed));
  if (q.url === '/gone') gone = true;
  if (q.url === '/down') down = true;
  if (q.url === '/up') down = false;
  if (q.url === '/clear') {
    got.length = pushed.length = 0;
    gone = down = false;
  }
  r.end(JSON.stringify(got));
}).listen(4464, () => console.log('mail ready'));
