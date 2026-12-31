import type { Metadata } from 'next';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'SB Jewellers Baramatikar — Staff Review Tracker',
  description:
    'Lifetime-free, ultra-fast Staff Review Tracker with live Rating of the Month leaderboard, weighted monthly scoring, and copy-paste Google Sheets & Apps Script Web App code.',
  openGraph: {
    title: 'SB Jewellers Baramatikar — Staff Review Tracker',
    description:
      'Track staff reviews, calculate weighted monthly scores, crown the Rating of the Month automatically, and deploy free with Google Sheets + Apps Script.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SB Jewellers Baramatikar — Staff Review Tracker',
    description:
      'Track staff reviews, calculate weighted monthly scores, and deploy free with Google Sheets + Apps Script.',
  },
  icons: {
    icon: '/images/sb-logo-google.png',
    apple: '/images/sb-logo-google.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        suppressHydrationWarning
        className="bg-[#FAF9F6] text-[#1C1A17] font-sans antialiased selection:bg-[#9A7426]/20 selection:text-[#1C1A17]"
      >
        <FirebaseProvider>{children}</FirebaseProvider>
      </body>
    </html>
  );
}
