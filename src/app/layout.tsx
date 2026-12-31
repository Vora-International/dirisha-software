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
/** Light, unless the person chose dark or "like my phone" in the settings. The bar of the phone goes along */
const look = async () => {
  const t = (await cookies()).get('theme')?.value;
  return t === 'dark' || t === 'auto' ? t : 'light';
};
const DAY = '#f1f2ee',
  NIGHT = '#0f131b';
export async function generateViewport(): Promise<Viewport> {
  const t = await look();
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor:
      t === 'auto'
        ? [
            { media: '(prefers-color-scheme: light)', color: DAY },
            { media: '(prefers-color-scheme: dark)', color: NIGHT },
          ]
        : t === 'dark'
          ? NIGHT
          : DAY,
  };
}

export default async function Root({ children }: { children: React.ReactNode }) {
  await headers(); // every page is made fresh, so that the security policy's one-time code is always right
  return (
    <html lang="en" className={await look()}>
      <body>
        {children}
        <Worker />
      </body>
    </html>
  );
}
