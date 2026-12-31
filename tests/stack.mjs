// Supabase on this computer, for tests: the real SQL on a real Postgres, reached through a real PostgREST.
// Only the login service, file storage and the mail server are played by this script.
// Needs Postgres 16+ running, `su postgres` allowed, and PostgREST at $POSTGREST. Never used in production.
import { createServer } from 'node:http';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
const SECRET = 'a-secret-only-for-tests-on-this-computer',
  REST = 3098,
  PORT = 3099,
  DB = 'dirisha_test';
const OLD = Number(process.env.OLD);
const here = (f) => new URL('../' + f, import.meta.url);
const su = (args, input) =>
  execFileSync('su', ['postgres', '-c', args], { input, stdio: ['pipe', 'pipe', 'pipe'] })
    .toString()
    .trim();
const sql = (q) => su(`psql -qtAX -v ON_ERROR_STOP=1 ${DB}`, q);
const lit = (s) => `'${String(s).replaceAll("'", "''")}'`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (c) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(c);
  return h + '.' + createHmac('sha256', SECRET).update(h).digest('base64url');
};
export const KEYS = { publishable: jwt({ role: 'anon' }), secret: jwt({ role: 'service_role' }) };

su(`dropdb --if-exists --force ${DB}`);
su(`createdb ${DB}`);
for (const f of [
  'tests/local.sql',
  ...readdirSync(here('supabase/migrations'))
    .sort()
    .slice(0, OLD || undefined) // OLD=2: the database before the last file, which the app must also live with
    .map((f) => 'supabase/migrations/' + f),
])
  sql(readFileSync(here(f), 'utf8'));
const rest = spawn(process.env.POSTGREST || 'postgrest', [], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PGRST_DB_URI: `postgres://authenticator:x@localhost:5432/${DB}`,
    PGRST_DB_SCHEMAS: 'public',
    PGRST_DB_ANON_ROLE: 'anon',
    PGRST_JWT_SECRET: SECRET,
    PGRST_SERVER_PORT: String(REST),
    PGRST_LOG_LEVEL: 'crit',
  },
});
process.on('exit', () => rest.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());

let files = {},
  refresh = new Map(),
  links = new Map(),
  dead = new Set();
const known = new Map(); // so that a login check costs what it costs in the real service: next to nothing
const factors = (id) =>
  JSON.parse(
    sql(
      `select coalesce(jsonb_agg(jsonb_build_object('id', id, 'friendly_name', friendly_name, 'factor_type', factor_type, 'status', status, 'created_at', created_at, 'updated_at', created_at)), '[]') from auth.mfa_factors where user_id = ${lit(id)}`,
    ),
  );
// The same code an app on a phone would show
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const totp = (key, step) => {
  const bits = [...key].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const k = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))),
    n = Buffer.alloc(8);
  n.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', k).update(n).digest(),
    o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
};
const outbox = []; // texts and what Safaricom was told
const person = (id) => {
  if (known.has(id)) return known.get(id);
  const p = look(id);
  if (p?.email_confirmed_at) known.set(id, p);
  return p;
};
const look = (id) => {
  const u = JSON.parse(sql(`select row_to_json(u) from auth.users u where id = ${lit(id)}`) || 'null');
  return (
    u && {
      id: u.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: u.email,
      email_confirmed_at: u.email_confirmed_at,
      app_metadata: {},
      user_metadata: {},
      factors: factors(id),
      created_at: '2026-01-01T00:00:00Z',
    }
  );
};
const open = new Map();
const session = (id, aal = 'aal1') => {
  const sid = randomUUID(),
    access_token = jwt({
      sub: id,
      role: 'authenticated',
      aud: 'authenticated',
      email: person(id).email,
      session_id: sid,
      aal,
      amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    r = randomBytes(9).toString('hex');
  refresh.set(r, { id, sid, aal });
  open.set(sid, id);
  return {
    access_token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: r,
    user: person(id),
  };
};
createServer(async (q, r) => {
  const c = [];
  for await (const x of q) c.push(x);
  const raw = Buffer.concat(c),
    u = new URL(q.url, 'http://x'),
    p = u.pathname,
    m = q.method;
  const out = (s, b) => (
    r.writeHead(s, { 'Content-Type': 'application/json' }),
    r.end(b === undefined ? '' : JSON.stringify(b))
  );
  const json = () => JSON.parse(raw.toString() || '{}'),
    tok = (q.headers.authorization || '').slice(7);
  let claims = {};
  try {
    claims = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url'));
  } catch {}
  const uid = claims.sub && !dead.has(claims.session_id) ? claims.sub : '';
  try {
    if (p === '/test/reset') {
      known.clear();
      sql(
        `truncate auth.users, public.accounts, private.tries, private.told${OLD ? '' : ', private.guests, private.staff'}, storage.objects cascade`,
      );
      files = {};
      outbox.length = 0;
      refresh = new Map();
      links = new Map();
      return out(200, {});
    }
    if (p === '/test/sql') return out(200, JSON.parse(sql(`select coalesce(jsonb_agg(x), '[]') from (${raw}) x`)));
    if (p === '/test/do') return (sql(raw.toString()), out(200, {}));
    if (p === '/test/outbox') return out(200, outbox);
    if (p === '/test/code') return out(200, totp(raw.toString(), Math.floor(Date.now() / 30000)));
    // Safaricom: these keys are right, everything else is refused
    if (p === '/daraja/oauth/v1/generate')
      return Buffer.from((q.headers.authorization || '').slice(6), 'base64').toString() === 'right-key-1:right-secret-1'
        ? out(200, { access_token: 'a-token', expires_in: '3599' })
        : out(400, { errorCode: '400.008.01', errorMessage: 'Invalid Authentication passed' });
    if (p === '/daraja/mpesa/c2b/v2/registerurl') {
      const b = json();
      outbox.push({ to: 'safaricom', ...b });
      return /m-?pesa|safaricom/i.test(b.ConfirmationURL + b.ValidationURL)
        ? out(400, { errorCode: '400.002.02', errorMessage: 'Bad Request - Invalid ConfirmationURL' })
        : out(200, { ConversationID: '1', ResponseCode: '0', ResponseDescription: 'success' });
    }
    if (p === '/at/version1/messaging') {
      const b = Object.fromEntries(new URLSearchParams(raw.toString()));
      outbox.push({ by: 'sms', ...b });
      return out(201, {
        SMSMessageData: { Message: 'Sent to 1/1', Recipients: [{ statusCode: 101, number: b.to, status: 'Success' }] },
      });
    }
    if (p.startsWith('/wa/')) {
      const b = json();
      outbox.push({ by: 'whatsapp', to: b.to, words: b.template.components[0].parameters.map((x) => x.text) });
      // this number has no WhatsApp, so the SMS takes over
      return b.to === '254700000009'
        ? out(400, { error: { code: 131026 } })
        : out(200, { messages: [{ id: 'wamid.1' }] });
    }
    if (!q.headers.apikey) return out(401, { message: 'No API key found in request' });
    if (p === '/auth/v1/admin/generate_link') {
      if (q.headers.apikey !== KEYS.secret)
        return out(403, { code: 403, error_code: 'not_admin', msg: 'User not allowed' });
      const b = json(),
        had = JSON.parse(
          sql(
            `select coalesce((select row_to_json(u) from auth.users u where email = ${lit(b.email.toLowerCase())}), 'null')`,
          ),
        );
      if (b.type === 'signup' && had?.email_confirmed_at)
        return out(422, {
          code: 422,
          error_code: 'email_exists',
          msg: 'A user with this email address has already been registered',
        });
      if (b.type !== 'signup' && !had)
        return out(404, { code: 404, error_code: 'user_not_found', msg: 'User with this email not found' });
      const id =
        b.type === 'signup'
          ? sql(
              `insert into auth.users (email, pass) values (${lit(b.email.toLowerCase())}, ${lit(b.password)}) on conflict (email) do update set pass = excluded.pass returning id`,
            )
          : had.id;
      const h = randomBytes(28).toString('hex');
      links.set(h, { id, type: b.type });
      return out(200, {
        ...person(id),
        action_link: 'http://x',
        hashed_token: h,
        email_otp: '123456',
        verification_type: b.type,
        redirect_to: '',
      });
    }
    if (p === '/auth/v1/verify') {
      const b = json(),
        l = links.get(b.token_hash);
      if (!l || l.type !== b.type)
        return out(403, { code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' });
      links.delete(b.token_hash);
      sql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = ${lit(l.id)}`);
      return out(200, session(l.id));
    }
    if (p === '/auth/v1/token') {
      const b = json();
      if (u.searchParams.get('grant_type') === 'refresh_token') {
        const f = refresh.get(b.refresh_token);
        if (!f || dead.has(f.sid))
          return out(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
        return out(200, session(f.id, f.aal));
      }
      const f = JSON.parse(
        sql(
          `select coalesce((select row_to_json(u) from auth.users u where email = ${lit(b.email.toLowerCase())} and pass = ${lit(b.password)}), 'null')`,
        ),
      );
      if (!f) return out(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      if (!f.email_confirmed_at)
        return out(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      return out(200, session(f.id));
    }
    if (p === '/auth/v1/logout') {
      const me = claims.session_id,
        scope = u.searchParams.get('scope') ?? 'global';
      for (const [sid, id] of open)
        if (id === uid && (scope === 'global' || (scope === 'others') === (sid !== me))) dead.add(sid);
      return out(204);
    }
    if (p === '/auth/v1/user') {
      if (!uid || !person(uid))
        return out(403, { code: 403, error_code: 'session_not_found', msg: 'Session not found' });
      if (m === 'PUT') sql(`update auth.users set pass = ${lit(json().password)} where id = ${lit(uid)}`);
      return out(200, person(uid));
    }
    const fa = /^\/auth\/v1\/factors(?:\/([0-9a-f-]+)(?:\/(challenge|verify))?)?$/.exec(p);
    if (fa) {
      if (!uid) return out(403, { code: 403, error_code: 'session_not_found', msg: 'Session not found' });
      const [, id, step] = fa;
      known.delete(uid);
      if (!id) {
        const key = [...randomBytes(32)].map((x) => B32[x % 32]).join('');
        const f = sql(
          `insert into auth.mfa_factors (user_id, friendly_name, secret) values (${lit(uid)}, ${lit(json().friendly_name ?? '')}, ${lit(key)}) returning id`,
        );
        return out(200, {
          id: f,
          type: 'totp',
          friendly_name: 'Phone',
          totp: {
            qr_code:
              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h3v3H0zM6 0h3v3H6zM0 6h3v3H0z"/></svg>',
            secret: key,
            uri: 'otpauth://totp/x',
          },
        });
      }
      const f = JSON.parse(
        sql(
          `select coalesce((select row_to_json(f) from auth.mfa_factors f where id = ${lit(id)} and user_id = ${lit(uid)}), 'null')`,
        ),
      );
      if (!f) return out(404, { code: 404, error_code: 'mfa_factor_not_found', msg: 'Factor not found' });
      if (m === 'DELETE') {
        if (f.status === 'verified' && claims.aal !== 'aal2')
          return out(422, {
            code: 422,
            error_code: 'insufficient_aal',
            msg: 'AAL2 required to unenroll verified factor',
          });
        sql(`delete from auth.mfa_factors where id = ${lit(id)}`);
        return out(200, { id });
      }
      if (step === 'challenge')
        return out(200, { id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
      const now = Math.floor(Date.now() / 30000);
      if (![now, now - 1].some((n) => totp(f.secret, n) === json().code))
        return out(422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      sql(`update auth.mfa_factors set status = 'verified' where id = ${lit(id)}`);
      return out(200, session(uid, 'aal2'));
    }
    if (p === '/auth/v1/.well-known/jwks.json') return out(200, { keys: [] });
    if (p.startsWith('/rest/v1/')) {
      const h = Object.fromEntries(
        Object.entries(q.headers).filter(([k]) =>
          ['authorization', 'content-type', 'prefer', 'accept', 'range'].includes(k),
        ),
      );
      if (!h.authorization || h.authorization.startsWith('Bearer sb_')) h.authorization = 'Bearer ' + q.headers.apikey;
      const a = await fetch(`http://localhost:${REST}${p.slice(8)}${u.search}`, {
        method: m,
        headers: h,
        body: raw.length ? raw : undefined,
      });
      r.writeHead(a.status, { 'Content-Type': a.headers.get('content-type') || 'application/json' });
      return r.end(Buffer.from(await a.arrayBuffer()));
    }
    // files: Postgres decides who may, this script keeps the bytes
    const may = (s) => {
      try {
        return sql(
          `begin; set local role ${uid ? 'authenticated' : 'anon'}; set local request.jwt.claims = ${lit(JSON.stringify({ sub: uid, aal: claims.aal }))}; ${s}; commit;`,
        );
      } catch {
        return null;
      }
    };
    const f = /^\/storage\/v1\/object\/(?:authenticated\/)?(meters|files)\/(.+)$/.exec(p);
    const gone = /^\/storage\/v1\/object\/(meters|files)$/.exec(p);
    if (gone && m === 'DELETE') {
      for (const n of json().prefixes)
        if (may(`delete from storage.objects where bucket_id = ${lit(gone[1])} and name = ${lit(n)} returning id`))
          delete files[n];
      return out(200, []);
    }
    if (f && m === 'POST') {
      if (raw.length > (f[1] === 'meters' ? 2097152 : 4194304)) return out(413, { message: 'too large' });
      if (may(`insert into storage.objects (bucket_id, name) values (${lit(f[1])}, ${lit(f[2])})`) === null)
        return out(403, { message: 'new row violates row-level security policy' });
      files[f[2]] = { type: q.headers['content-type'], data: raw };
      return out(200, { Key: f[2], path: f[2], Id: '1' });
    }
    if (f) {
      if (!may(`select id from storage.objects where bucket_id = ${lit(f[1])} and name = ${lit(f[2])}`))
        return out(400, { message: 'Object not found' });
      r.writeHead(200, { 'Content-Type': files[f[2]].type });
      return r.end(files[f[2]].data);
    }
    out(404, { message: 'not found ' + p });
  } catch (x) {
    console.error(p, String(x.stderr || x));
    out(500, { message: String(x.stderr || x) });
  }
}).listen(PORT, () => console.log('local stack ready'));
