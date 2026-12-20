import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nestmate — find a roommate you can trust',
  description: 'Verified roommate matching. Have a room or need one — swipe, match, and chat safely.',
  appleWebApp: { capable: true, title: 'Nestmate', statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#2E5B4F', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
