import type { Metadata, Viewport } from 'next'
import { PUBLIC_CONTACT_EMAIL } from '@/lib/public-email'
import { HOME_DESCRIPTION, HOME_TITLE, SITE_URL, organizationJsonLd } from '@/lib/site'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  keywords: [
    'enterprise GenAI consulting',
    'agentic operations',
    'incident intelligence',
    'RAG',
    'GraphRAG',
    'MCP',
    'data engineering',
    'OpenStinger',
    'Ingre',
    'Sunrise Gen AI',
  ],
  authors: [{ name: 'Sunrise Gen AI LLC' }],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/sunrise-gen-ai-icon.png', type: 'image/png', sizes: '1024x1024' },
    ],
    apple: '/sunrise-gen-ai-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#000816',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta property="og:email" content={PUBLIC_CONTACT_EMAIL} />
        <meta property="og:video" content={`${SITE_URL}/social/og-preview.mp4`} />
        <meta property="og:video:secure_url" content={`${SITE_URL}/social/og-preview.mp4`} />
        <meta property="og:video:type" content="video/mp4" />
        <meta property="og:video:width" content="1200" />
        <meta property="og:video:height" content="630" />
        <link
          rel="preload"
          href="/fonts/cormorant-garamond-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/source-serif-4-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'if(location.protocol==="http:"&&(location.hostname==="sunrisegenai.com"||location.hostname==="www.sunrisegenai.com"))location.replace("https://"+location.host+location.pathname+location.search+location.hash)',
          }}
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd()).replace(/</g, '\\u003c'),
          }}
        />
        {children}
      </body>
    </html>
  )
}
