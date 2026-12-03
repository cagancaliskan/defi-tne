# Lifecycle — the two state machines (ADR-01)

**Generated from `domain/lifecycle/transitions.ts` (`LISTING_TRANSITIONS` / `SLICE_TRANSITIONS`).
Do not hand-edit the tables below — change the constants and re-run
`pnpm tsx scripts/gen-lifecycle-matrix.ts`, which also regenerates `domain/lifecycle/matrix.json`;
`tests/unit/domain/lifecycle/matrix.test.ts` fails the build if this file's source of truth
and the JSON ever disagree.**

The listing is the offer; its lifecycle ends at `listed` plus its exits. The slice carries
everything from `matched` onward — a match against a listing, one unit of what actually
transfers. Mode 1 is exactly one slice per listing; Modes 2/3 with `divisible=true` may
carry many. No state in either table permits an exit once it reaches its own "printed"
equivalent (`listed` for the listing chain's happy path is itself terminal except for its
two named exits; `executed`/`settled`/`printed` on the slice chain have no exit at all —
this is enforced by the *absence* of a row, not a special case in the trigger).

## Listing — `intake → attested → kyb_cleared → consent_precheck → listed`

| from | to | kind | guard |
|---|---|---|---|
| intake | attested | happy | `g_attested` |
| attested | kyb_cleared | happy | `g_kyb` |
| kyb_cleared | consent_precheck | happy | `g_precheck` |
| consent_precheck | listed | happy | `g_listed` |
| intake | rejected | exit | `g_rejected` |
| attested | rejected | exit | `g_rejected` |
| kyb_cleared | rejected | exit | `g_rejected` |
| consent_precheck | rejected | exit | `g_rejected` |
| listed | withdrawn | exit | `free` |
| listed | expired | exit | `g_listing_expired` |

`g_rejected` reason codes (`domain/lifecycle/transitions.ts` `REJECTED_REASON_CODES`):
`attestation_failed · kyb_failed · class_refused_in_writing · authority_unknown ·
stolen_inventory_red · corridor_empty · credit_broker · promotional ·
unverified_commitment · under_120_days`.

## Slice — `matched → consent_requested → consented → executed → settled → printed`

| from | to | kind | guard |
|---|---|---|---|
| matched | consent_requested | happy | `g_consent_requested` |
| consent_requested | consented | happy | `g_consented` |
| consented | executed | happy | `g_executed` |
| executed | settled | happy | `g_settled` |
| settled | printed | happy | `g_printed` |
| matched | withdrawn | exit | `g_withdrawn_from_matched` |
| matched | expired | exit | `g_slice_expired` |
| consent_requested | expired | exit | `g_slice_expired` |
| consented | expired | exit | `g_slice_expired` |
| consent_requested | refused | exit | `g_refused` |
| consented | failed_execution | exit | `g_failed_execution` |
| failed_execution | refunded | exit | `g_refunded` |

Notes carried from the guard implementations (`domain/lifecycle/guards.ts`):

- `g_withdrawn_from_matched` requires the buyer's documented costs to already be paid
  (a `payment_event(kind='collect')` to the buyer) — withdrawal from `matched` is never free.
- `g_slice_expired` (like `g_listing_expired`) fires once `ops.now()::date > transfer_by`;
  any funds already collected are refunded in full and no fee is charged
  (`expiredRefundPolicy`).
- `g_refused` requires a provider's written refusal document; no fee.
- `g_failed_execution` fires only once `consented_at + 10 business days` has passed with
  no `execution_confirmation` on file (`executionDeadline` in `domain/lifecycle/clocks.ts`,
  business-day math from `domain/clock`).
- `g_refunded` requires the refund to equal the full amount collected.
- `g_executed`'s and `g_printed`'s SLA checks (10 business days / 2 business days) are
  **advisory** — a late confirmation or a late print still transitions; only the detail
  string on the guard result records the lateness (integrity.md §1.12: "else advisory").

Two exit reasons of the buyer's confirmation (founder decision 4, 25 Sep 2026; migration
`0606_buyer_confirmation.sql`; ADR-0003 amendment). The matrix is unchanged: they are guards on
two exits that already exist. A buyer that chose the option confirms a Mode 1 match's price and
units before the provider is asked (`g_consent_requested` refuses `buyer_confirmation_pending`
until it has, as do the consent door and a trigger on `market.consent_request`).

| from | to | exit reason | when |
|---|---|---|---|
| matched | withdrawn | `buyer_declined` | the buyer declined its confirmation; no costs (`g_withdrawn_from_matched` passes on the `declined` row), fees voided, units back on offer |
| matched | expired | `confirmation_lapsed` | two business days (the buyer's calendar, the end of the last day in its own timezone) without a decision; nothing collected, no fee, units back on offer (`g_slice_expired` passes on a pending or lapsed confirmation past `due_at` — the SEC-028 funding-window pattern) |

The buyer is reminded three times after the first notice — when one business day is left, four
hours and one hour before the deadline (founder answer Q-F5; `confirmationReminderDue` in
`domain/lifecycle/clocks.ts`, sent by the `transfer_by_expiry` job).

## Clocks (`domain/lifecycle/clocks.ts`)

| function | formula |
|---|---|
| `transferBy(expiresOn, consentCycleDays)` | `expiresOn − consentCycleDays` (calendar days) |
| `executionDeadline(consentedAt, calendar)` | `consentedAt + 10 business days` |
| `payoutDeadline(fundsCollectedAt)` | `fundsCollectedAt + 28 calendar days` (Invariant 2) |
| `printDeadline(settledAt, calendar)` | `settledAt + 2 business days` |
| `daysToConsent(sentAt, consentedAt)` | elapsed calendar days |
| `hoursToClose(intakeAt, printedAt)` | elapsed wall-clock hours |
| `minRemainingDaysRule(expiresOn, today, consentCycleKnown)` | `expiresOn − today ≥ 120`, waived once the consent cycle is measured (`domain/lifecycle/guards.ts`) |
| `confirmationDueOn(matchedAt, calendar)` | the match's UTC date + 2 business days (`CONFIRMATION_WINDOW_BUSINESS_DAYS`; the database floor `market.confirmation_window_business_days()`) |
| `confirmationReminderDue(dueAt, now)` | the latest of `dueAt − 24h`, `− 4h`, `− 1h` that has come while `now < dueAt`, else none |

Business-day arithmetic (`addBusinessDays`, `businessDaysBetween`, TR/US 2026–2028 holiday
tables) is owned by `domain/clock` (P3e); this package codes against the agreed signature
and does not implement calendars itself.
