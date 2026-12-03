/* lib/theme.ts — the cookie → the choice → the stamp (the landing rebuild, 14 Oct 2026).

   Since 14 Oct 2026 an absent cookie depends on who is asking: the root layout passes `system` for a
   stranger (no Better Auth session cookie) and `dark` for a signed-in person, so a stranger's
   <html> carries no stamp and follows the operating system (founder). A valid cookie always wins,
   whoever is asking, and the default fallback is still the dark ground every other caller relies on
   (components/app/shell-data.ts). */
import { describe, expect, it } from 'vitest'

import { readTheme, themeStamp, THEME_CHOICES, THEME_COOKIE, type ThemeChoice } from '@/lib/theme'

describe('readTheme — the fallback table', () => {
  const rows: { cookie: string | undefined; fallback: ThemeChoice | undefined; want: ThemeChoice; why: string }[] = [
    // No cookie: the caller's fallback.
    { cookie: undefined, fallback: undefined, want: 'dark', why: 'no fallback named: the dark ground (a signed-in seat, the shell)' },
    { cookie: undefined, fallback: 'dark', want: 'dark', why: 'signed in, no cookie' },
    { cookie: undefined, fallback: 'system', want: 'system', why: 'a stranger, no cookie: the operating system' },
    { cookie: undefined, fallback: 'light', want: 'light', why: 'any named fallback is honoured' },
    // An unrecognised or empty cookie is no choice: the fallback again.
    { cookie: '', fallback: 'system', want: 'system', why: 'an empty cookie is no choice' },
    { cookie: 'sepia', fallback: 'system', want: 'system', why: 'an unknown value is no choice' },
    { cookie: 'DARK', fallback: 'system', want: 'system', why: 'the values are exact, lower case' },
    { cookie: 'sepia', fallback: undefined, want: 'dark', why: 'unknown, no fallback named: dark' },
    // A real choice wins over any fallback.
    { cookie: 'light', fallback: 'system', want: 'light', why: 'a stranger who chose light' },
    { cookie: 'dark', fallback: 'system', want: 'dark', why: 'a stranger who chose dark' },
    { cookie: 'system', fallback: 'dark', want: 'system', why: 'a signed-in person who chose the system' },
    { cookie: 'light', fallback: 'dark', want: 'light', why: 'a signed-in person who chose light' },
    { cookie: 'system', fallback: undefined, want: 'system', why: 'the choice, with no fallback named' },
  ]

  for (const r of rows) {
    it(`${JSON.stringify(r.cookie)} with fallback ${r.fallback ?? '(default)'} → ${r.want} — ${r.why}`, () => {
      expect(r.fallback === undefined ? readTheme(r.cookie) : readTheme(r.cookie, r.fallback)).toBe(r.want)
    })
  }
})

describe('themeStamp — what <html> carries', () => {
  it('light and dark stamp themselves; system stamps nothing, so the operating system decides', () => {
    expect(themeStamp('light')).toBe('light')
    expect(themeStamp('dark')).toBe('dark')
    expect(themeStamp('system')).toBeNull()
  })

  it('a stranger with no cookie gets no stamp; a signed-in person with none gets dark', () => {
    expect(themeStamp(readTheme(undefined, 'system'))).toBeNull()
    expect(themeStamp(readTheme(undefined, 'dark'))).toBe('dark')
  })

  it('the cookie name and the three choices are unchanged', () => {
    expect(THEME_COOKIE).toBe('te-theme')
    expect([...THEME_CHOICES]).toEqual(['light', 'dark', 'system'])
  })
})
