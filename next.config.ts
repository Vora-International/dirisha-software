import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingIncludes: { '/**': ['./assets/*'] },
  // A tab opened again within half a minute is shown at once. Anything saved clears this
  experimental: { serverActions: { bodySizeLimit: '4.4mb' }, staleTimes: { dynamic: 0, static: 30 } },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      // Search engines may show the welcome page. Bills, reports and everything behind the login stay out
      {
        source: '/((?!welcome$|robots\\.txt$|sitemap\\.xml$|llms\\.txt$|share\\.jpg$|icon).*)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
};
export default config;
