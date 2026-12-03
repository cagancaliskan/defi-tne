/* domain/fx/record — the FX rate OF RECORD: which published figure becomes `register.fx_rate`, for which day, and when the
   second source's disagreement means there is no rate that day (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision
   11; plan "PART 3", "FX (live-ready in stage A)"). Pure TS, `Decimal`, no I/O, no clock: the job
   (lib/jobs/fx-ingest.ts) hands it what it read.

   THE POLICY IS THE ACCOUNTANT'S (founder F10, pending). Three words and a percentage, from the environment:

     FX_RECORD_SOURCE              `tcmb` (the only source of record; the ECB is the cross-check, never the record)
     FX_RECORD_KIND                which of the central bank's figures: `buying` (default) | `selling` | `banknote_buying` |
                                   `banknote_selling` (`buying` and `selling` mean the FOREX figures, "döviz alış/satış");
                                   `forex_buying` and `forex_selling` are accepted as the same words spelled out
     FX_RECORD_DAY                 `same_day` (default): the bulletin dated D is the rate of day D.
                                   `previous_day`: the rate of day D is the bulletin of the last business day before D — so
                                   the bulletin dated B is filed under B + 1, and the lookup's fall-back to the nearest
                                   PRIOR date carries it over a weekend or a holiday exactly as the rule does.
     FX_CROSSCHECK_TOLERANCE_PCT   default 1.5: how far (in percent of the ECB's figure) the central bank's rate may sit from
                                   the ECB-derived rate before the day gets NO rate.

   An unset or blank variable is its default. A value outside the vocabulary THROWS (`FxPolicyError`): a typo on a
   deployment must stop the job where `ops.job_run` records it, not quietly record on another rule. The policy is stamped on
   every rate it files (`register.fx_rate.policy`, `policyTag`), so a rate always says under which rule it was chosen. */
import { Decimal, dec } from '@/domain/decimal'
import { addCalendarDays, epochDayOf, isoDateOfEpochDay } from '@/domain/clock'
import type { IsoDate } from '@/domain/lifecycle/time'

/** The four figures the Central Bank of the Republic of Türkiye publishes per currency, and the ECB's one. */
export const TCMB_KINDS = ['forex_buying', 'forex_selling', 'banknote_buying', 'banknote_selling'] as const
export type TcmbKind = (typeof TCMB_KINDS)[number]
export const ECB_KIND = 'reference' as const
export type ObservationKind = TcmbKind | typeof ECB_KIND
export type ObservationSource = 'tcmb' | 'ecb'

export const RECORD_DAYS = ['same_day', 'previous_day'] as const
export type RecordDay = (typeof RECORD_DAYS)[number]

export const DEFAULT_TOLERANCE_PCT = '1.5'
/** A tolerance above this is a typo, not a policy (a rate 50 % apart is not "cross-checked"). */
export const MAX_TOLERANCE_PCT = 50

export interface FxRecordPolicy {
  source: 'tcmb'
  kind: TcmbKind
  day: RecordDay
  /** Percent of the ECB-derived rate. */
  tolerancePct: Decimal
}

export class FxPolicyError extends Error {
  readonly code = 'fx_policy_invalid'
  constructor(readonly variable: string, expected: string) {
    super(`${variable}: expected ${expected}`)
    this.name = 'FxPolicyError'
  }
}

type Env = Readonly<Record<string, string | undefined>>

/** The words FX_RECORD_KIND accepts, and the figure each names. */
const KIND_WORDS: Readonly<Record<string, TcmbKind | undefined>> = {
  buying: 'forex_buying', selling: 'forex_selling', forex_buying: 'forex_buying', forex_selling: 'forex_selling',
  banknote_buying: 'banknote_buying', banknote_selling: 'banknote_selling',
}

function word(env: Env, name: string): string {
  return (env[name] ?? '').trim().toLowerCase().replace(/-/g, '_')
}

/** The recording rule this environment names. Throws `FxPolicyError` on a word outside the vocabulary. */
export function parseRecordPolicy(env: Env = process.env): FxRecordPolicy {
  const source = word(env, 'FX_RECORD_SOURCE') || 'tcmb'
  if (source !== 'tcmb') throw new FxPolicyError('FX_RECORD_SOURCE', 'tcmb (the ECB is the cross-check, not a source of record)')

  const kindWord = word(env, 'FX_RECORD_KIND') || 'buying'
  const kind = Object.hasOwn(KIND_WORDS, kindWord) ? KIND_WORDS[kindWord] : undefined
  if (!kind) throw new FxPolicyError('FX_RECORD_KIND', 'buying | selling | banknote_buying | banknote_selling')

  const dayWord = word(env, 'FX_RECORD_DAY') || 'same_day'
  if (!(RECORD_DAYS as readonly string[]).includes(dayWord)) throw new FxPolicyError('FX_RECORD_DAY', RECORD_DAYS.join(' | '))

  const tolText = (env.FX_CROSSCHECK_TOLERANCE_PCT ?? '').trim() || DEFAULT_TOLERANCE_PCT
  let tolerancePct: Decimal
  try {
    tolerancePct = dec(tolText)
  } catch {
    throw new FxPolicyError('FX_CROSSCHECK_TOLERANCE_PCT', `a number of percent, above 0 and at most ${MAX_TOLERANCE_PCT}`)
  }
  if (!tolerancePct.isFinite() || tolerancePct.lte(0) || tolerancePct.gt(MAX_TOLERANCE_PCT)) {
    throw new FxPolicyError('FX_CROSSCHECK_TOLERANCE_PCT', `a number of percent, above 0 and at most ${MAX_TOLERANCE_PCT}`)
  }
  return { source: 'tcmb', kind, day: dayWord as RecordDay, tolerancePct }
}

/** `tcmb/forex_buying/same_day` — what `register.fx_rate.policy` holds for a rate this policy filed. */
export function policyTag(p: Pick<FxRecordPolicy, 'source' | 'kind' | 'day'>): string {
  return `${p.source}/${p.kind}/${p.day}`
}

/** The day a bulletin dated `bulletinDate` is the rate OF (see FX_RECORD_DAY above). */
export function effectiveDate(bulletinDate: IsoDate, day: RecordDay): IsoDate {
  return day === 'same_day' ? bulletinDate : addCalendarDays(bulletinDate, 1)
}

/** TRY per 1 USD from the ECB's two euro quotes (units of each currency per 1 EUR): `TRY ÷ USD`. */
export function ecbUsdTry(eurTry: Decimal, eurUsd: Decimal): Decimal {
  if (eurUsd.lte(0)) throw new RangeError('ecbUsdTry: the EUR/USD quote must be positive')
  return eurTry.div(eurUsd)
}

export interface CrossCheck {
  /** Within tolerance. */
  ok: boolean
  /** |record − reference| ÷ reference × 100, rounded half-even to 4 decimals. */
  diffPct: Decimal
}

/** Is `record` within `tolerancePct` percent of the independent `reference`? The boundary is inclusive. */
export function crossCheck(record: Decimal, reference: Decimal, tolerancePct: Decimal): CrossCheck {
  if (reference.lte(0)) throw new RangeError('crossCheck: the reference rate must be positive')
  const diffPct = record.minus(reference).abs().div(reference).times(100).toDP(4, Decimal.ROUND_HALF_EVEN)
  return { ok: diffPct.lte(tolerancePct), diffPct }
}

/** Is `iso` (`YYYY-MM-DD`) a real calendar date? 31 February is not: the round trip through the epoch day moves it. */
export function isCalendarDate(iso: string): iso is IsoDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && isoDateOfEpochDay(epochDayOf(iso)) === iso
}
