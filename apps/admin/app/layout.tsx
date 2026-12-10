// apps/admin/app/layout.tsx
import { getLocale, getMessages } from 'next-intl/server';
import Script from 'next/script';
import Providers from './providers';
import React from 'react';
import { IBM_Plex_Mono } from 'next/font/google';
import localFont from 'next/font/local';

// B Burgers brand type (same files as the mobile apps + web): Montserrat for
// Latin, Cairo for Arabic. global.css builds --font-body / --font-display /
// --font-brand from these two, leading with Cairo under [dir="rtl"].
const montserrat = localFont({
  src: [
    { path: '../lib/assets/fonts/Montserrat_400Regular.ttf', weight: '400' },
    { path: '../lib/assets/fonts/Montserrat_500Medium.ttf', weight: '500' },
    { path: '../lib/assets/fonts/Montserrat_600SemiBold.ttf', weight: '600' },
    { path: '../lib/assets/fonts/Montserrat_700Bold.ttf', weight: '700' },
    { path: '../lib/assets/fonts/Montserrat_800ExtraBold.ttf', weight: '800' },
  ],
  variable: '--font-montserrat',
  display: 'swap',
});

const cairo = localFont({
  src: [
    { path: '../lib/assets/fonts/Cairo_400Regular.ttf', weight: '400' },
    { path: '../lib/assets/fonts/Cairo_500Medium.ttf', weight: '500' },
    { path: '../lib/assets/fonts/Cairo_700Bold.ttf', weight: '700' },
    { path: '../lib/assets/fonts/Cairo_900Black.ttf', weight: '900' },
  ],
  variable: '--font-cairo',
  display: 'swap',
});

const monoFont = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

const RTL_LOCALES = new Set(['ar']);

export const metadata = {
  title: 'B Burgers Admin',
  icons: { icon: '/favicon.png' },
};

export default async function RootLayout({
  children,
}: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages({ locale });
  const dir = RTL_LOCALES.has(locale) ? 'rtl' : 'ltr';

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${montserrat.variable} ${cairo.variable} ${monoFont.variable}`}
    >
      <head>
        <Script id="microsoft-clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window, document, "clarity", "script", "tjqxrz689j");`}
        </Script>
      </head>
      <body>
        {/* ✅ pass locale */}
        <Providers locale={locale} messages={messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}