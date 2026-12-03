/* The seed is deterministic or it is not a fixture. mulberry32, seeded from SEED_RNG, so
   the same command produces the same database every time and a screenshot taken today
   still matches the numbers tomorrow. No Math.random anywhere in db/seed. */

import { Decimal, dec } from '@/domain/decimal'

export interface Prng {
  /** [0, 1) */
  next(): number
  /** An integer in [min, max]. */
  int(min: number, max: number): number
  /** A decimal string with `dp` places, uniform in [min, max]. */
  decimal(min: number, max: number, dp: number): string
  /** One element of the array. */
  pick<T>(xs: readonly T[]): T
  /** A shuffled copy. */
  shuffle<T>(xs: readonly T[]): T[]
}

export function mulberry32(seed: number): Prng {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const prng: Prng = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    // The draw is a float (it is a random number, not money); the ROUNDING is a Decimal,
    // because the string this returns goes straight into a numeric column.
    decimal: (min, max, dp) => dec(String(min + next() * (max - min))).toDP(dp, Decimal.ROUND_HALF_EVEN).toString(),
    pick: (xs) => xs[Math.floor(next() * xs.length)],
    shuffle: (xs) => {
      const out = [...xs]
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
  }
  return prng
}

/** The process-wide seed PRNG. `SEED_RNG` in .env (default 20260914). */
export function seedPrng(): Prng {
  const raw = process.env.SEED_RNG ?? '20260914'
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n)) throw new Error(`db/seed/prng: SEED_RNG must be an integer, got ${JSON.stringify(raw)}`)
  return mulberry32(n)
}
