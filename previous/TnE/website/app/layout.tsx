import type { Metadata } from 'next'
import { display, body, data } from './fonts'
import { Nav } from '@/components/nav'
import { SiteFooter } from '@/components/site-footer'
import './globals.css'

/* Canonical always points at exchangeof.ai regardless of which domain served the page
   (BUILD.md §12). exchangeofai.com is meant to 301 here; until it does, the canonical
   still resolves the duplicate. */
export const metadata: Metadata = {
  metadataBase: new URL('https://exchangeof.ai'),
  title: {
    default: 'Exchange of AI — the price of compute',
    template: '%s — Exchange of AI',
  },
  description:
    'We measure committed AI capacity: what a company contracted, when it expires, and how much will go unused.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: 'https://exchangeof.ai',
    siteName: 'Exchange of AI',
    images: [{ url: '/og/index.png', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image' },
  /* The SOLID mark, and only here. logo/README.md's hard rule is that solid and open
     never appear on the same surface — the page carries open, and browser chrome is a
     different surface where the README explicitly assigns solid ("favicon, avatar, app
     icon, every small or square placement"). */
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  robots: { index: true, follow: true },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${data.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* Same-origin FILE, not an inline script: §12's CSP is nonce-free and strict, so
            script-src 'self' forbids inline outright. Placed first in <body> so it runs
            before anything paints. It also stamps data-js, which is what lets the CSS
            hide the elements the motion layer animates away from — no JS, no hiding. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- deliberate. This must
            run BEFORE first paint or an explicit theme choice flashes the wrong ground on
            every navigation. It is 500 bytes, same-origin, and first in <body>, so nothing
            has painted when it blocks. next/script cannot help: beforeInteractive needs
            the React runtime, which this site does not ship (see strip-runtime.mjs). */}
        <script src="/theme.js" />

        {/* ACT 0 · the load sequence. Server-rendered but display:none until theme.js
            stamps data-booting, so a visitor without JavaScript never sees a curtain that
            will not lift. Once per session — a curtain you have already watched is an
            obstacle, not an entrance. The three bars draw in their own order, 9 then 16
            then 11, which is the mark's actual geometry. */}
        <div id="boot" aria-hidden="true">
          <div className="boot-in">
            <svg className="boot-mark" width="86" height="76" viewBox="0 0 16 14" aria-hidden="true">
              <g fill="currentColor" className="text-[var(--color-accent)]">
                <rect x="0" y="0" width="9" height="3.4" />
                <rect x="0" y="5.3" width="16" height="3.4" />
                <rect x="0" y="10.6" width="11" height="3.4" />
              </g>
            </svg>
            {/* The full string is rendered but hidden, purely to reserve its width. The
                typed copy sits on top of it. Without this the line reflows on every
                keystroke and CLS stops being zero — measured at 0.00121, which is small and
                is still not zero, and zero is the gate. */}
            <div className="boot-line">
              <span className="boot-ghost">COMMITTED AI CAPACITY — ISTANBUL</span>
              <span className="boot-typed" data-text="COMMITTED AI CAPACITY — ISTANBUL" />
            </div>
          </div>
        </div>
        {/* Structured data. NO foundingDate and NO legal-entity fields, because no entity
            has been incorporated — asserting one in machine-readable form would be the same
            claim /legal explicitly declines to make, just harder for a person to spot.
            This survives strip-runtime because ld+json is a data block, not script. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'Exchange of AI',
              url: 'https://exchangeof.ai',
              description:
                'Measures committed AI compute capacity: what a company contracted, when it expires, and how much will go unused.',
              location: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Istanbul', addressCountry: 'TR' } },
              email: 'hello@exchangeof.ai',
            }),
          }}
        />
        <Nav />
        <main>{children}</main>
        <SiteFooter />
        {/* Behaviour, deferred. The page is complete without it — every route renders
            correctly with JavaScript disabled (BUILD.md §9), because the server renders
            the FINAL state and script only animates away from it. */}
        <script src="/motion.js" defer />
        {/* The hero lattice. Deferred, same-origin, and entirely optional: it never
            initialises under prefers-reduced-motion or without WebGL, and the hero is
            composed by CSS either way. */}
        <script src="/shader.js" defer />
      </body>
    </html>
  )
}
