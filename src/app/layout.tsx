import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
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
  themeColor: '#ffffff',
};

export default async function Root({ children }: { children: React.ReactNode }) {
  await headers(); // every page is made fresh, so that the security policy's one-time code is always right
  return (
    <html lang="en">
      <body>
        {children}
        <Worker />
      </body>
    </html>
  );
}
