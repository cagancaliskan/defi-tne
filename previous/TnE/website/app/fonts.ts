// Self-hosted, subset by scripts/subset-fonts.mjs. Zero third-party requests is a hard
// rule (BUILD.md §1): this project sells careful data handling and cannot ship a page that
// transmits every visitor's IP to a font CDN.
//
// adjustFontFallback generates a metric-matched fallback @font-face so the swap costs no
// layout shift. CLS 0.000 is a gate and the tell that the type was set by someone who cared.
import localFont from 'next/font/local'

/* THE DISPLAY VOICE. Martian Mono, OFL-1.1 (Evil Martians / Roman Shamin), from
   @fontsource-variable and instanced at wght=800 wdth=80 by scripts/subset-fonts.mjs.

   BUILD.md §5 mandates Newsreader here; the first override was Departure Mono, a bitmap
   terminal face, and this is the second. Cagan retired the bitmap face at the fourth visual
   pass — it had stopped working at display scale, which is the failure mode of every pixel
   face: charming at 40px, crude at 100. Martian Mono keeps what Departure was chosen for,
   the instrument read that ties the headline to the data tables, and loses the retro read.

   Two properties earn it the job. It has a real 800 weight, and weight is where a display
   register comes from on a dark ground where type optically thins — Departure had exactly
   one weight and no way to push. And it has a width axis, so a naturally wide monospace can
   be narrowed to fit the measure instead of dictating the copy.

   display: 'swap' and adjustFontFallback back ON, both of which Departure Mono could not
   have: it was a bitmap face with no metric-compatible fallback, so it needed 'block' to
   avoid a visible jolt. Martian Mono is an ordinary outline monospace, so the metric-matched
   fallback works and the swap is invisible — which is strictly better, because 'block' means
   a beat of nothing on a slow connection. */
export const display = localFont({
  src: '../public/fonts/martian-display.woff2',
  weight: '800',
  style: 'normal',
  display: 'swap',
  preload: true,
  variable: '--font-display',
  adjustFontFallback: 'Arial',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
})

export const body = localFont({
  src: [
    { path: '../public/fonts/plex-sans-400.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plex-sans-500.woff2', weight: '500', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-body',
  adjustFontFallback: 'Arial',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
})

export const data = localFont({
  src: [
    { path: '../public/fonts/plex-mono-400.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plex-mono-500.woff2', weight: '500', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-data',
  adjustFontFallback: 'Arial',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
})
