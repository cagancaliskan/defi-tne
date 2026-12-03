/* The refusal catalogue for the admin area (staff Layer 1) and the regulator landing.
   Mirrors components/desk/refusals.ts's shape but owned here. A refusal is a product
   feature (product.md §0): it renders in --critical with a reason CODE and the corpus
   rule it enforces, and it writes an audit_event. */
import { corpusRule } from '@/lib/actions/lifecycle/types'

export const ADMIN_REFUSALS = {
  /** integrity §2.3 — the static permission matrix. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 08 §6 — the seat holds the verb, but the session is an impersonation, which only reads
   *  (lib/auth/access.ts `assert`; `permissionRefusal` in lib/actions/admin/guard.ts). */
  impersonation_refused: '08 §6 — an impersonated session only reads: nothing is written in another person’s name',
  /** integrity §2.4 GOV3 — a staff seat may not read the index administrator. */
  barrier_crossing: 'integrity §2.4 GOV3 — a session holding a staff role may not read the index administrator',
  /** ADR-09 — a person may not hold both a te_staff and a benchmark_admin seat. */
  exclusive_org_types: 'ADR-09 — a person may not hold both a te_staff and a benchmark_admin seat',
  /** 08 §11 — a halt scope must be a named CB4-CB9 scope, and restore is four-eyes. */
  halt_four_eyes_required: '08 §11 — restoring a halt needs a second named approver, distinct from the one who called it',
  /** ADR-17 — ops.clock_override is dev-only; app.env must be dev. */
  clock_dev_only: 'ADR-17 — ops.clock_override refuses any write unless app.env = dev',
  /** Round 3 Part 4a — the business clock is the real date unless MOCK_CLOCK=1; only the
   *  demo clock is set or advanced (lib/actions/admin/clock.ts, scripts/clock.ts). */
  demo_clock_off: 'plan "make it real" Part 4a — the business clock is the real date unless the demo clock (MOCK_CLOCK=1) is on; only the demo clock moves by hand',
  /** the /admin/clock "set" form's own input validation. */
  invalid_instant: 'expected an ISO 8601 instant, e.g. 2026-09-14T09:00:00Z',
  /** 20 §9 — a standardised market_form may only ever trade posted. */
  standardised_needs_counsel: 'plan Invariant / the instrument_rule CHECK — standardised is "chosen with counsel", not a one-click toggle',
  /** market.instrument_rule_no_overlap EXCLUDE on (provider, instrument, region, data_class, validity). */
  overlapping_validity: '20 §9 — a bitemporal instrument rule may not overlap an existing validity window',
  /** admin.mocks — a control-panel write while a CB7 secret-reads halt is open. */
  halt_blocks_secret_reads: '16 §10.1; 08 §11 — the secret store refuses while a CB7 (secret_reads) halt is open',
  /** the referenced row does not exist, or is outside what this session may see. */
  not_found: 'the referenced row does not exist',

  /* SECURITY-R1 (SEC-001, SEC-011, SEC-014, SEC-015). The rule texts restate lib/auth/step-up.ts
     `STEP_UP_RULE` and lib/auth/mfa.ts `MFA_RULE`, which live in server modules a client bundle
     may not import; the same bytes as components/account/refusals.ts. */
  /** SEC-011 — suspend, restore, reset two-step sign-in and impersonation ask for the password
   *  again within ten minutes (lib/auth/step-up.ts `requireStepUp`). */
  step_up_required: 'SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  /** SEC-011 — a held session: this role needs two-step sign-in and it is off. */
  mfa_required: 'SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  /** 04 §8 GOV4 (SEC-015) — a held session: the staff trading prohibition is older than a year. */
  trading_prohibition_stale: '04 §8 GOV4 — a staff or index seat acts only under a trading prohibition signed or reaffirmed in the last year',
  /** SEC-001 — the last administrator locked out is a support ticket nobody can answer. */
  cannot_suspend_self: 'SEC-001 — an administrator never suspends their own account',
  /** SEC-001 — the operating organisation, and the actor’s own, are not suspended from here. */
  cannot_suspend_staff_org: 'SEC-001 — the operating organisation and the administrator’s own organisation are never suspended from this page',
  /** SEC-011 — a second factor is reset by another administrator, never by its holder. */
  mfa_reset_self: 'SEC-011 — two-step sign-in is reset by another administrator, never by the person who holds it',
  /** SEC-014 — every impersonation names why, and the reason is written to the audit chain. */
  impersonation_reason_required: 'SEC-014 — an impersonation starts only with a reason, such as the support ticket, written to the audit chain',
  /** ADR-0012 (founder answer Q-F2, 25 Sep 2026) — a masked email is shown in full for one
   *  person, with a reason, written to the audit chain first (lib/actions/admin/users.ts). */
  reveal_reason_required: 'ADR-0012 — a person’s full email is shown only with a reason, such as the support ticket, written to the audit chain first',

  /* SECURITY-R2 (SEC2-015, SEC2-019, SEC2-020, SEC2-053; hand-off H-15). */
  /** SEC2-015 — twenty whole-address reveals per operator per hour, then this, and compliance is
   *  paged once (lib/actions/admin/users.ts `revealEmailAction`). */
  reveal_budget: 'ADR-0012; SECURITY-R2 SEC2-015 — an operator shows a limited number of whole addresses an hour, and a burst pages compliance',
  /** SEC2-019 — a search that is someone's whole address is a reveal, which needs its reason. */
  full_address_is_a_reveal: 'ADR-0012; SECURITY-R2 SEC2-019 — a whole email address is shown only through Open details on the person, with a reason',
  /** SEC2-020 — a sealed search opens for its own operator and view, for a short while. */
  search_expired: 'SECURITY-R2 SEC2-020 — a people search travels sealed, for its own operator and view, and expires',
  /** SEC2-019 — sixty people or organisation searches per operator per hour. */
  search_budget: 'SECURITY-R2 SEC2-019 — an operator runs a limited number of people searches an hour, and a burst pages compliance',
  /** Debt #50 (0109): the erasure takes the person's signing and buying grants away first; this is
   *  0101's seat trigger meeting a grant given in between, and the operator simply tries again. */
  anonymise_grants_live: 'ADR-0003 #9; debt #50 (0109) — the erasure takes authority away before the seats go; a grant given meanwhile stops it once',

  /* Round 3 · Stage 6 (plan Part 4d): the bootstrap acts — Create organisation, Add instrument
     rule (lib/actions/admin/orgs.ts, lib/actions/admin/instruments.ts). */
  /** 0004 — exactly one operating organisation; the very first is made by `pnpm te org create`. */
  staff_org_exists: 'ADR-09; 0004 — there is exactly one operating organisation, and it already exists',
  /** 0004 — exactly one index administrator organisation (ADR-10). */
  index_org_exists: 'ADR-10; 0004 — there is exactly one index administrator organisation, and it already exists',
  /** ADR-11 — an organisation starts with a person who already has an account. */
  first_person_no_account: 'ADR-11 — a new organisation starts with a person who already has an account here',
  /** ADR-09 — the first person of a new organisation holds no seat anywhere yet. */
  first_person_has_seat: 'ADR-09; SECURITY-R1 SEC-015 — the first person of a new organisation holds no seat elsewhere yet',
  /** 0104 — a staff or index seat is the person's only kind of seat. */
  org_type_exclusivity: '0104; SECURITY-R1 SEC-015 — a staff or index seat is the person’s only kind of seat',
  /** 0007 instrument_rule_no_overlap — one rule in force per provider, instrument, region and data class. */
  rule_exists: '20 §9; 0007 — one instrument rule is in force per provider, instrument, region and data class',
} as const

export type AdminRefusalCode = keyof typeof ADMIN_REFUSALS

export function adminRefusalRule(code: AdminRefusalCode): string {
  return ADMIN_REFUSALS[code]
}

/** Falls back to the lifecycle catalogue for a refusal that reached the admin package
 *  through a shared primitive (e.g. a four-eyes check) it does not itself define. */
export function anyRefusalRule(code: string): string {
  if (code in ADMIN_REFUSALS) return ADMIN_REFUSALS[code as AdminRefusalCode]
  return corpusRule(code)
}
