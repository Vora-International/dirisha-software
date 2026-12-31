import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import './app.css';
import { Worker } from '@/ui/worker';

export const metadata: Metadata = {
  title: { default: 'Dirisha', template: '%s | Dirisha' },
  description: 'Rent, water and electricity on one bill.',
  robots: { index: false, follow: false },
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
  appleWebApp: { capable: true, title: 'Dirisha', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1f2ee' },
    { media: '(prefers-color-scheme: dark)', color: '#0f131b' },
  ],
};

export default async function Root({ children }: { children: React.ReactNode }) {
  await headers(); // every page is made fresh, so that the security policy's one-time code is always right
  const theme = (await cookies()).get('theme')?.value;
  return (
    <html lang="en" className={theme === 'dark' || theme === 'light' ? theme : 'auto'}>
      <body>
        {children}
        <Worker />
      </body>
    </html>
  );
}
