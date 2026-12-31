import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const OPEN = /^\/(welcome|sign-in|sign-up|forgot|confirm|p\/|offline|api\/cron$|api\/paid\/|two-step)/;

/** Runs before every page: keeps the session fresh, sends strangers to sign in, and sets the content security policy. */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64'),
    dev = process.env.NODE_ENV === 'development';
  const policy = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; ');
  const build = () => {
    const h = new Headers(request.headers);
    h.set('x-nonce', nonce);
    h.set('content-security-policy', policy);
    return NextResponse.next({ request: { headers: h } });
  };
  let response = build(),
    signedIn = false;

  const path = request.nextUrl.pathname;
  if (!path.startsWith('/p/') && path !== '/offline' && path !== '/api/cron' && !path.startsWith('/api/paid/')) {
    const app = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' : 'http://');
    const db = createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      cookieOptions: { name: 'dirisha', httpOnly: true, secure: app.startsWith('https'), sameSite: 'lax', path: '/' },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (all) => {
          all.forEach(({ name, value }) => request.cookies.set(name, value));
          response = build();
          all.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await db.auth.getClaims();
    signedIn = !!data?.claims?.sub;
    if (!signedIn && !OPEN.test(path)) {
      if (path.startsWith('/api/')) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
      const to = request.nextUrl.clone();
      to.pathname = path === '/' ? '/welcome' : '/sign-in';
      to.search = path === '/' ? '' : `?next=${encodeURIComponent(path)}`;
      return NextResponse.redirect(to);
    }
  }
  response.headers.set('Content-Security-Policy', policy);
  if (signedIn) response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|llms\\.txt|share\\.jpg|.*\\.(?:png|svg|webp|woff2|ico)$).*)',
  ],
};
