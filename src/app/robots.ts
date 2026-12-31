import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';
export const dynamic = 'force-dynamic';
/** Private pages are not listed here: they say "noindex" themselves, and search engines must be able to read that */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${env.app}/sitemap.xml` };
}
