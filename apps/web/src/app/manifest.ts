import type { MetadataRoute } from 'next';

/** Lets people install the web app on their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nestmate — find a roommate you can trust',
    short_name: 'Nestmate',
    description: 'Verified roommate matching. Have a room or need one: swipe, match, and chat safely.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    background_color: '#F5EFE6',
    theme_color: '#2E5B4F',
    orientation: 'portrait',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
