/* A browser and operating system in words, from a User-Agent header (SECURITY-R1 SEC-066,
   SEC-034).

   The sessions list printed the raw User-Agent string and the new-sign-in notice had nothing
   to say about where a sign-in came from. Both now say "Chrome · macOS". The words are product
   names, identical in both locales (house rule 10: names are never translated), so the mail
   and the page can carry them as they are. A header this does not recognise reads as null and
   the caller prints its own "Unknown device" copy; nothing here guesses.

   It is a label, never a security decision: a User-Agent is whatever the client says. The
   new-sign-in check keys on `deviceKey` — a short hash of the whole header — only to decide
   whether to SEND a notice, which errs towards sending one. */
import { createHash } from 'node:crypto'

const BROWSERS: readonly [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\bOPR\/|\bOpera\b/, 'Opera'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bChrome\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
]

const SYSTEMS: readonly [RegExp, string][] = [
  [/\biPhone\b|\biPad\b|\biPod\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bLinux\b/, 'Linux'],
]

function first(ua: string, table: readonly [RegExp, string][]): string | null {
  for (const [re, name] of table) if (re.test(ua)) return name
  return null
}

export type DeviceWords = { browser: string | null; os: string | null }

/** The browser and the operating system a User-Agent names, each or both null. */
export function deviceWords(userAgent: string | null | undefined): DeviceWords {
  const ua = (userAgent ?? '').slice(0, 512)
  if (ua === '') return { browser: null, os: null }
  return { browser: first(ua, BROWSERS), os: first(ua, SYSTEMS) }
}

/** "Chrome · macOS", "Chrome", "macOS", or null when neither is recognised. */
export function deviceLabel(userAgent: string | null | undefined): string | null {
  const { browser, os } = deviceWords(userAgent)
  const parts = [browser, os].filter((p): p is string => p !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** A short, stable key for "this browser on this system" — the sha256 of the header, first
 *  sixteen hex characters. Stored on the sign-in audit row, never the header itself. */
export function deviceKey(userAgent: string | null | undefined): string {
  return createHash('sha256').update((userAgent ?? '').slice(0, 512)).digest('hex').slice(0, 16)
}
