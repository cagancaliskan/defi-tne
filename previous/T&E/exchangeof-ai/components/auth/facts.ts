/* Corpus figures the auth and onboarding surfaces show, in the shape of content/facts.ts.

   WHY THIS FILE EXISTS, AND THAT IT SHOULD NOT: CLAUDE.md rule 2 puts every corpus-sourced
   figure in `content/facts.ts` with a source and a provenance tag. That file is owned by
   P0/P3f and P2 may not edit it (docs/ownership.json), so the seven figures P2 needs and
   `content/facts.ts` does not yet carry live here, with the same discipline — key, value,
   unit, corpus source, tag. P2's report asks P3f to move them across; when they land,
   delete this file and read them through `fact()`.

   Numbers enter copy ONLY as `{value}` placeholders formatted by fmt-v0 (ADR-19), which is
   what `authFigure()` below returns. */
import { dec } from '@/domain/decimal'
import { count, pct } from '@/lib/fmt/fmt-v0'
import type { ProvenanceTag } from '@/domain/enums'
import { fact, type FactKey } from '@/content/facts'

export type AuthFact = {
  key: string
  value: string
  unit: 'days' | 'bd' | 'hours' | 'minutes' | 'count' | 'ratio'
  /** Corpus location, or the decision that stands in for one. Never empty. */
  source: string
  tag: ProvenanceTag
  note?: string
}

export const AUTH_FACTS = [
  // ── onboarding decision clocks ──────────────────────────────────────────
  {
    key: 'kyb.decision_sla_bd',
    value: '15',
    unit: 'bd',
    source: '09 §6(d)',
    tag: 'HARD',
    note: 'seller onboarding: 15 business days to decision',
  },
  {
    key: 'kyb.incorporation_age_risk_days',
    value: '90',
    unit: 'days',
    source: '08 §2.1',
    tag: 'HARD',
    note: 'incorporation age is a risk input, not a gate: lower cap until 90 clean days',
  },
  {
    key: 'kyb.young_entity_collateral_ratio',
    value: '0.25',
    unit: 'ratio',
    source: '08 §2.1',
    tag: 'HARD',
  },

  // ── sign-in and invitations ─────────────────────────────────────────────
  {
    key: 'auth.invitation_expiry_hours',
    value: '48',
    unit: 'hours',
    source: 'ADR-11 (plan, Better Auth mechanics)',
    tag: 'MED',
  },
  {
    key: 'auth.lockout_attempts',
    value: '5',
    unit: 'count',
    source: 'PRD §2.9 requires a lockout and names no number — P2 chose five',
    tag: 'EST',
  },
  {
    key: 'auth.lockout_window_minutes',
    value: '15',
    unit: 'minutes',
    source: 'PRD §2.9 requires a lockout and names no window — P2 chose fifteen minutes',
    tag: 'EST',
  },

  // ── security ────────────────────────────────────────────────────────────
  {
    key: 'security.credential_rotation_reminder_days',
    value: '180',
    unit: 'days',
    source: '05 §2.9',
    tag: 'HARD',
    note: 'forced rotation reminder at 180 days',
  },
] as const satisfies readonly AuthFact[]

export type AuthFactKey = (typeof AUTH_FACTS)[number]['key']

const BY_KEY: ReadonlyMap<string, AuthFact> = new Map(AUTH_FACTS.map((f) => [f.key, f]))

/** Look a fact up. Throws — a missing fact is a build error, never a blank. */
export function authFact(key: AuthFactKey): AuthFact {
  const f = BY_KEY.get(key)
  if (!f) throw new Error(`components/auth/facts: no fact ${key}`)
  return f
}

/** The display string for a fact, through fmt-v0, for a `{value}` placeholder in a
 *  message. Ratios render as a percentage, everything else as a count. */
export function authFigure(key: AuthFactKey): string {
  const f = authFact(key)
  if (f.unit === 'ratio') return pct(dec(f.value).times(100), 0)
  return count(f.value)
}

/** The same, for an entry that already lives in `content/facts.ts`. Ratios render as a
 *  percentage; everything else as a count. Numbers enter copy only this way (ADR-19). */
export function contentFigure(key: FactKey): string {
  const f = fact(key)
  if (f.unit === 'ratio') return pct(dec(f.value).times(100), 0)
  if (f.unit === '%') return pct(f.value, 1)
  return count(f.value)
}
