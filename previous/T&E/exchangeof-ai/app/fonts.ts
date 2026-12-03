/* THE TYPE — rebuilt 18 Sep 2026 on the founder's direction. The Newsreader serif +
   IBM Plex pairing that came from the marketing site is gone; it read as the thing the
   founder called AI-slop. Geist is the grotesk the 21st.dev references they chose are
   set in, and it is the right register for an instrument: neutral, tight, modern.

   Self-hosted from public/fonts, vendored out of the `geist` package. Zero third-party
   requests is still a hard rule (CLAUDE.md rule 8) and still a product claim: this
   product sells careful data handling and cannot ship a page that transmits every
   visitor's IP to a font CDN. Google Fonts is therefore NOT how these arrive, even
   though every reference component loads them that way.

   TWO faces since 19 Sep 2026, not three. `--font-display` was a second @font-face of the
   same Geist Sans file, loaded so a headline could be called a display cut — and the
   founder's type scale has no display tier: the page title is 20px semibold and nothing in
   the app goes above 30px. A second face of one family is a second preload for nothing, so
   it is gone. `--font-body` is Geist Sans (Tailwind's `font-sans`) and `--font-data` is
   Geist Mono (`font-mono`), for figures, codes and stamps. */
import localFont from 'next/font/local'

export const body = localFont({
  src: '../public/fonts/geist-sans-variable.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  preload: true,
  variable: '--font-body',
  adjustFontFallback: 'Arial',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
})

export const data = localFont({
  src: '../public/fonts/geist-mono-variable.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  preload: true,
  variable: '--font-data',
  adjustFontFallback: 'Arial',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
})

/** The class that puts both variables on <html>. */
export const fontVariables = `${body.variable} ${data.variable}`
