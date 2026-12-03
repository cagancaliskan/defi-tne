/* What Technical does not offer, and the names people search it by (spec C7, §3.3.6, critique 2
   B8). We publish one value per series per day and no per-day volume, so every indicator that
   needs trade volume or intraday highs and lows would be computed on numbers that do not exist.
   The fixing is already a volume-weighted mean of prints: a VWAP of fixings would be a mean of
   means dressed as a volume measure. A search that matches one of these shows
   `indicators.notOffered` with the indicator's own name and a link to how the value is made.

   The names are indicator names — trade vocabulary, identical in both locales, never translated
   (like a ticker). Matching is on lower-cased words, locale-invariant. */

export const NOT_OFFERED: readonly { name: string; aliases: readonly string[] }[] = [
  { name: 'VWAP', aliases: ['vwap', 'volume weighted', 'volume-weighted'] },
  { name: 'Volume', aliases: ['volume', 'vol', 'hacim'] },
  { name: 'OBV', aliases: ['obv', 'on balance', 'on-balance'] },
  { name: 'MFI', aliases: ['mfi', 'money flow'] },
  { name: 'ATR', aliases: ['atr', 'average true range', 'true range'] },
  { name: 'Stochastic', aliases: ['stochastic', 'stoch', 'stokastik'] },
  { name: 'ADX', aliases: ['adx', 'directional movement', 'dmi'] },
  { name: 'Parabolic SAR', aliases: ['sar', 'parabolic'] },
  { name: 'Ichimoku', aliases: ['ichimoku', 'kumo'] },
]

/** The not-offered indicator a search names, or null. A query of two letters or fewer never
 *  matches (a stray keystroke is not a question). */
export function notOffered(query: string): string | null {
  const q = query.trim().toLowerCase()
  if (q.length < 3) return null
  for (const n of NOT_OFFERED) if (n.aliases.includes(q)) return n.name
  for (const n of NOT_OFFERED) if (n.aliases.some((a) => a.startsWith(q) || q.startsWith(a))) return n.name
  return null
}
