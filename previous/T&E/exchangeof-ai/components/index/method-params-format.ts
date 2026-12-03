/* The two pure helpers of a parameter field — kept OUT of the 'use client' module so a server
   component (app/[locale]/(index)/index/_sheets/propose.tsx) can draw a value in force without
   calling a client function from the server (Round 4 · Part 2 · FIX, S38; slot 8 found
   "Attempted to call drawParam() from the server"). method-params-fields.tsx re-exports them. */

/** "40" → 0.4 for a share, "1,25" → 1.25; null when it is not a number. */
export function parseParam(text: string, percent: boolean): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return null
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return percent ? Number((n / 100).toPrecision(12)) : n
}

/** The value in force as a field draws it: a share × 100, without float noise (0.3 → "30"); in Turkish
 *  the decimal mark is a comma, as the Rules page prints it ("1,25"). Parsing takes either. */
export function drawParam(value: number, percent: boolean, locale = 'en'): string {
  const text = String(percent ? Number((value * 100).toPrecision(12)) : value)
  return locale === 'tr' ? text.replace('.', ',') : text
}
