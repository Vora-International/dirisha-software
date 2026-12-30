// A mail server for tests. Keeps what arrives and shows it at http://localhost:4464
import { createServer } from 'node:http';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
const got = [];
let down = false;
new SMTPServer({
  secure: true,
  onAuth: (a, _, cb) => (a.password === 'mail-test' && !down ? cb(null, { user: 1 }) : cb(new Error('no'))),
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
createServer((q, r) => {
  if (q.url === '/down') down = true;
  if (q.url === '/up') down = false;
  if (q.url === '/clear') got.length = 0;
  r.end(JSON.stringify(got));
}).listen(4464, () => console.log('mail ready'));
