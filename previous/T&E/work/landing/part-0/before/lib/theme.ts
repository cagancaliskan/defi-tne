/* The theme choice — pure, and deliberately NOT in components/theme-switch.tsx.

   The switch is a client component; a `'use client'` module's exports are client
   references, so the root layout could not CALL readTheme() from the server. These two
   functions are read on the server (to stamp <html> before the first paint, which is what
   prevents the flash) and on the client (when the visitor picks one), so they belong to
   neither side.

   Since 18 Sep 2026 the ground state is DARK. A venue is read in a dark room beside other
   terminals, and the dark palette is also the better-measured one — --color-faint clears
   4.34:1 on the dark ground against 3.09:1 on the light one. Light stays first-class and is
   still forced for print, the PDF and the shared report link. */

/** What <html> carries. `null` = no attribute = follow the operating system. */
export type Theme = 'light' | 'dark'
/** What the visitor chose. `system` is a choice, not the absence of one. */
export type ThemeChoice = 'light' | 'dark' | 'system'

export const THEME_COOKIE = 'te-theme'
export const THEME_CHOICES = ['light', 'dark', 'system'] as const

/** The cookie value → the choice. Anything absent or unrecognised is the dark ground. */
export function readTheme(cookie: string | undefined): ThemeChoice {
  return cookie === 'light' || cookie === 'dark' || cookie === 'system' ? cookie : 'dark'
}

/** The choice → the `data-theme` stamp. `null` writes no attribute. */
export function themeStamp(choice: ThemeChoice): Theme | null {
  return choice === 'system' ? null : choice
}
