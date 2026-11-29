import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Forecast - Prediction Markets',
    short_name: 'Forecast',
    description: 'Discover, create and trade prediction markets on Solana devnet.',
    start_url: '/',
    display: 'standalone',
    background_color: '#090f1c',
    theme_color: '#090f1c',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
