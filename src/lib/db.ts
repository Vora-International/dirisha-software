import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// The browser never talks to the database. Its session lives in cookies that scripts cannot read
const cookieOptions = () => ({
  name: 'dirisha',
  httpOnly: true,
  secure: env.app.startsWith('https'),
  sameSite: 'lax' as const,
  path: '/',
});

/** The database as the signed-in person. Row level security applies to everything asked here. */
export const db = cache(async () => {
  const jar = await cookies();
  return createServerClient(env.url, env.key, {
    cookieOptions: cookieOptions(),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Pages cannot set cookies. src/proxy.ts refreshes the session before a page is made
        }
      },
    },
  });
});

/** The database as nobody. Only the one paper behind a link can be opened with it. */
export const stranger = () =>
  createClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });

/** The server's own key. Only for what no person asks: login links, slowing down guessing, sending notices, and payments M-Pesa reports. */
export const asServer = () =>
  createClient(env.url, env.secret, { auth: { persistSession: false, autoRefreshToken: false } });

export async function allow(key: string, max: number, seconds: number) {
  const { data, error } = await asServer().rpc('allow', { p_key: key, p_max: max, p_seconds: seconds });
  if (error) throw new Error('The guard could not be asked: ' + error.message);
  return data === true;
}

export async function loginLink(type: 'signup' | 'recovery', email: string, password?: string) {
  const auth = asServer().auth.admin;
  const { data, error } =
    type === 'signup'
      ? await auth.generateLink({ type, email, password: password! })
      : await auth.generateLink({ type, email });
  if (error) return { token: null, code: error.code ?? 'error' };
  return { token: data.properties.hashed_token, code: '' };
}
