/* One commitment term, formatted the way a reader reads it (Wave 1 quiet pass, 24 Sep 2026;
   the CODE→WORD rows of /register/commitments/[id] and /register/commitments/[id]/verify).

   Both pages used to print a term's stored form: `true`, `false`, `unknown`, `take_or_pay`,
   `2026-03-01`, `120000.00`, each in a <code>. The verify page did it on purpose — "the
   entered string is the thing under review" — but the entered string of a boolean is a
   checkbox, and of a date a date: the second person compares the Order Form's words with
   these words, and "Yes" against "the customer may true up" is the comparison they make. So
   both pages now read the same formatter:
     · money through <Money> in the term's own currency (ADR-06), never a bare string;
     · dates through <Stamp mode="dateOnly">;
     · an enum as its gloss, the code in `title` and `data-code` (CLAUDE.md rule 10);
     · a yes/no term as "Yes" / "No", and an unstated one as "Not stated in the Order Form"
       (`register.form.tri.*`, `common.notStated`).
   The code stays the record's own word: the export, the CSV and the audit row carry it.

   No hooks and no translation call inside: the page builds `TermLabels` once. */
import type { ReactNode } from 'react'

import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import type { CommitmentRow } from '@/lib/queries/register/commitments'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { codeWords, rateUnitLabel } from '@/lib/ui/labels'

/* `has` is optional: a plain `(key) => string` still works, and then an unknown unit reads as its
   own words (`rateUnitLabel` asks the translator before it translates). */
type T = ((key: string) => string) & { has?: (key: string) => boolean }

export type TermLabels = {
  yes: string
  no: string
  notStated: string
  /** `register.detail.feeNull` — why an unknown termination fee matters. */
  feeNull: string
  finalExchangeUsed: string
  overage: (code: string) => string
  rollover: (code: string) => string
  structure: (code: string) => string
  /** A committed rate's unit as words (`register.form.unit.*`): "per PTU-month", never `per_ptu_month`.
   *  Optional so a stub that predates it still types; without it the unit reads as its code's words. */
  rateUnit?: (code: string) => string
}

/** `t` is the `register` translator; `notStated` is `common.notStated`. */
export function termLabels(t: T, notStated: string): TermLabels {
  return {
    yes: t('form.tri.yes'),
    no: t('form.tri.no'),
    notStated,
    feeNull: t('detail.feeNull'),
    finalExchangeUsed: t('form.field.finalExchangeUsed'),
    overage: (code) => t(`enum.overage.${code}`),
    rollover: (code) => t(`enum.rollover.${code}`),
    structure: (code) => t(`enum.structure.${code}`),
    rateUnit: (code) => rateUnitLabel(t, code, 'form.unit'),
  }
}

const cur = (c: string | null | undefined): Currency => (c === 'TRY' ? 'TRY' : 'USD')

function Word({ code, children }: { code: string; children: ReactNode }) {
  return (
    <span title={code} data-code={code} className="inline-block first-letter:uppercase">
      {children}
    </span>
  )
}

const Muted = ({ children }: { children: ReactNode }) => <span className="text-muted-foreground">{children}</span>

/** The term `field` (a clause key, snake_case: `ends_on`, `true_up_right`) of commitment `c`. */
export function termValue(c: CommitmentRow, field: string, L: TermLabels): ReactNode {
  const yesNo = (v: boolean | null) => (v === null ? <Muted>{L.notStated}</Muted> : v ? L.yes : L.no)
  const money = (v: string | null, currency: string | null | undefined) => (v === null || v === '' ? <Muted>—</Muted> : <Money v={v} currency={cur(currency)} />)
  const date = (v: string | null) => (v ? <Stamp iso={v} mode="dateOnly" /> : <Muted>—</Muted>)
  switch (field) {
    case 'amount':
      return money(c.amount, c.currency)
    case 'starts_on':
      return date(c.startsOn)
    case 'ends_on':
      return date(c.endsOn)
    case 'committed_rate':
      return c.committedRate ? (
        <span>
          <Money v={c.committedRate} currency={cur(c.committedRateCurrency ?? c.currency)} />
          {c.committedRateUnit ? (
            <span className="text-muted-foreground" title={c.committedRateUnit} data-code={c.committedRateUnit}>
              {' '}
              {L.rateUnit ? L.rateUnit(c.committedRateUnit) : codeWords(c.committedRateUnit)}
            </span>
          ) : null}
        </span>
      ) : (
        <Muted>—</Muted>
      )
    case 'min_draw_per_period':
      return money(c.minDrawPerPeriod, c.currency)
    case 'overage_rate_basis': {
      const code = c.overageRateBasis ?? 'unknown'
      return <Word code={code}>{L.overage(code)}</Word>
    }
    case 'termination_fee':
      return c.terminationFee ? money(c.terminationFee, c.terminationFeeCurrency ?? c.currency) : <Muted>{L.feeNull}</Muted>
    case 'rollover':
      return <Word code={c.rollover}>{L.rollover(c.rollover)}</Word>
    case 'true_up_right':
      return yesNo(c.trueUpRight)
    case 'early_cancel_terms':
      return c.earlyCancelTerms ? <span>{c.earlyCancelTerms}</span> : <Muted>—</Muted>
    case 'model_locked':
      return c.modelLocked ? (c.lockedModels.length ? <span>{c.lockedModels.join(', ')}</span> : L.yes) : L.no
    case 'exchangeable':
      return (
        <span>
          {c.exchangeable ? L.yes : L.no}
          {c.finalExchangeUsed ? <span className="ml-2 text-caption text-muted-foreground">{L.finalExchangeUsed}</span> : null}
        </span>
      )
    case 'exchange_policy_cliff':
      return date(c.exchangePolicyCliff)
    case 'scope_changeable':
      return yesNo(c.scopeChangeable)
    case 'portable':
      return yesNo(c.portable)
    case 'dedicated_hardware':
      return c.dedicatedHardware ? L.yes : L.no
    case 'economic_structure':
      return c.economicStructure ? <Word code={c.economicStructure}>{L.structure(c.economicStructure)}</Word> : <Muted>{L.notStated}</Muted>
    default: {
      const v = (c as unknown as Record<string, unknown>)[field]
      return v === null || v === undefined || v === '' ? <Muted>—</Muted> : <span>{String(v)}</span>
    }
  }
}
