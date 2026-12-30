import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dirisha',
    short_name: 'Dirisha',
    description: 'Rent, water, electricity and Wi-Fi on one bill.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f1f2ee',
    theme_color: '#f1f2ee',
    icons: [
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcuts: [
      { name: 'Enter readings', url: '/readings' },
      { name: 'Add a payment', url: '/payments/new' },
    ],
  };
}
