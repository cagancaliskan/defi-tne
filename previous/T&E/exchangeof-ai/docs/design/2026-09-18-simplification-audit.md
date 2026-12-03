# Simplification audit — every design defect, listed

**Exchange of AI · 18 September 2026 · 131 pages · 8 areas · 2 locales**

> **STATUS — 19 September 2026: closed.** Commits `6ac6682`, `2700665`, `182f9b2`,
> `327c73a` and what follows them close every blocker and the substance of the rest. Read
> those commit messages for what changed and why; read this document for what was wrong.
> Four findings were held back on the first pass, for stated reasons rather than by
> omission; they were asked for and are done. What each one turned out to be is at the end,
> under *Held back, then done*.

You said you cannot tell what is happening on which menu, that everything is its own
button, that actions appear in menus that do not own them, and that the product shows
controls to people who cannot use them and walks them to the last step before saying no.

All four are real. This document lists **135 defects**, every one anchored to a file and a
line, every one re-checked by a second pass that tried to refute it. Nothing here is a
matter of taste — the styling work is finished and is deliberately out of scope.

**Verification.** 12 auditors read the source, then 12 independent verifiers re-opened every
cited file and re-ran every claimed count with instructions to refute. 77 findings came back
CONFIRMED unchanged; 58 came back OVERSTATED — real, but with a corrected count or severity,
and the corrected number is what appears below. The most surprising claims (no sign-out,
onboarding dead end, the idempotency key, the four-eyes lift) I then verified a third time by
hand before including them.

| | count |
|---|---|
| 🔴 Blocker — the product is unusable or wrong here | **27** |
| 🟠 Major — a user will be confused, blocked or misled | **79** |
| 🟡 Minor — friction, inconsistency, polish | **29** |
| **Total** | **135** |

---

## Read this part first

### Three of these are not design problems. They are bugs.

**1 · The idempotency key is shared between tenants.** Six buyer-side forms mint their
idempotency key with React's `useId()`, which is deterministic — every user at the same
place in the render tree gets the same string. The server looks that key up with
`where key = $key and action = $action`, with **no tenant and no user in the predicate**
(`lib/queries/auth/idempotency.ts:29`), and `ops.idempotency_key.key` is the table's sole
primary key. So tenant B clicking "Accept NDA" can be handed tenant A's stored `ok` response
from up to 24 hours earlier. No row is written for B, the form vanishes as though it worked,
and B then meets `nda_not_accepted` everywhere with no explanation. `nda-form.tsx:9,13`.
Every other form family in the product correctly uses `crypto.randomUUID()`.

**2 · Nobody can sign out.** `SignOutButton` is rendered in exactly two places:
`/settings/security` — a page in no sidebar, no ⌘K entry and no area tab — and `/waitlist`,
which is pre-approval only. `/settings/security` is behind `customerOnlyGate`, so **staff,
provider, index and regulator seats have no sign-out at all, anywhere in 131 pages.** And
because `stopImpersonatingAction` is written and registered but rendered by no component,
an `ops_admin` who clicks Impersonate is stuck as that user with no exit but clearing
cookies. `components/app/shell.tsx:88` declares the header slot for exactly this — *"sign-out,
impersonation notice"* — and none of the 21 `<Shell>` call sites fills it.

**3 · The four-eyes lift can never be approved.** `/compliance/ladder` hands
`ApproveLiftForm` a `compliance.sanction_event` id in a prop named `fourEyesActionId`. The
handler looks it up in `ops.four_eyes_action`, where it can never exist, and throws
`not_found` — for every user, in every state. A suspended tenant with no filed appeal stays
suspended forever. All three stages (Request / Approve / Apply) also render at once, before
anything has been requested. `compliance/ladder/page.tsx:85`.

### The four defects you named, measured

**"Every single thing is a separate button."** One component file,
`components/desk/admin-forms.tsx`, renders **13 separate `<form>` elements**, each with its
own submit button. Across the product there are 108 such form instances. Meanwhile "submit
this form" has **eight different visual appearances**: the same 232-character accent-outline
class string is copy-pasted byte-identical into four files, and the design-system `<Button>`
accounts for only ~19% of clickable elements. Nothing in the interface teaches what a button
looks like, so nothing can be skimmed.

**"Owned by another menu but has a button on the dashboard."** The clearest case is Settings.
Six settings pages exist. Two of them — Billing and Payout — are filed in the **Register**
sidebar under a group called "Governance". The other four — Org, Members, Roles, Security —
are in **no menu at all**; they exist only as entries in a private `TABS` array inside the
frame that renders them (`settings-frame.tsx:38`), so the tab strip is visible only once you
are already on one of the four. The two halves do not link to each other. `routes.settings.root`
(`/settings`) is declared and has no page, so trimming the URL 404s. And because
`areaOf('/settings/org')` returns `null`, those pages render **an empty sidebar with no area
tab highlighted** — you are, literally, nowhere.

**"We show the button even if the user cannot access it."** `lib/nav/types.ts` declares
`NavItem.permissions` with the comment *"Shown only when the session holds this permission"*.
Eleven nav items populate it. **No code reads it.** `shell-data.ts:43` filters on `devOnly`
and nothing else. So an `owner` seat — who cannot create a listing, only a `signing_officer`
can — is offered "New listing" in the sidebar. Deeper: `DeskFrame`, `ComplianceFrame`,
`AdminFrame` and `ProviderFrame` expose **no permission predicate at all**, so no page in
those four areas can gate a control even if it wanted to. That is **65 ungated action
controls**. `RegisterFrame` and `IndexFrame` already do this correctly and 27 pages use it —
the pattern exists and was applied to 2 areas of 8.

**"Or take them to the last step and then error."** The listing wizard is eight steps —
commitment, slice, provenance declaration, attestation poll, corridor, sanctions screen,
consent precheck, sign. At step 8, after every one of those has written real rows, it refuses
`finality_ack_missing` — a single row on the tenant, readable before step 1. The wizard page
even declares a `finality` field on its draft object and hardcodes it to `false`: the slot
where the preflight belonged is present and empty. The buy side is worse: `/market/rfq/new`
gates nothing, so an ineligible buyer creates an RFQ, sellers are invited, sellers submit
sealed quotes, the window closes — and the buyer is refused at Accept. Every seller did that
work for nothing.

### The one thing a new user meets first is a dead end

A newly approved customer lands on `/onboarding/profile`, fills twelve fields, and presses a
button labelled **"Save and continue"** (`messages/en/onboarding.json:10`). A green "Saved."
box appears. Nothing continues. `saveProfileAction` returns `ok('saved')` and does not
redirect. The next step in the rail is `upcoming`, and `stepper.tsx:44` renders any upcoming
step as `<span aria-disabled="true">` — not a link. The sidebar is empty, because onboarding
belongs to no area. **There is no control on the page that reaches step 2.** The only way
forward is to type `/onboarding/kyb` into the address bar.

And `/onboarding` is in no sidebar and no ⌘K entry, so a user who closes the tab can never
get back — and is never told their setup is unfinished. They land on `/register`, which looks
normal, and they never learn why the Market refuses them.

The e2e suite could not catch this: `auth.spec.ts` reaches every onboarding step with
`page.goto()`, never with a click.

### The words are the largest single cause

`<StateChip>` exists so a raw enum always arrives with a plain-language gloss beside it. Its
own docstring sets the contract: *"the code is what the CSV, the API and the audit trail say;
the gloss is what the reader understands."* **Roughly 63% of the glosses are the code
itself**, with underscores turned into spaces. So the chip renders `consent_requested ·
consent requested`. Two columns wide, saying the same thing twice, 254 times across the
product. It is an unimplemented feature that looks implemented, which is exactly why nobody
noticed — every page passes the lint and every page is unreadable.

Refusals have the same shape: **85% tell you only what failed, never what to do**, and every
one prints an internal citation — "20 §5 D10", "08 §2.4", "Invariant 23" — to documents that
exist nowhere in the product. The label is "REF", never expanded anywhere.

And the buttons name the machinery rather than the outcome: *Poll the attestation · Compute
the corridor · Run the screen · Run the precheck · Freeze baseline*. On the register hub, two
adjacent buttons labelled "Latest report" and "Generate a report" point at **the same href**,
and "Reports" is already in the sidebar three inches away — three entry points, one
destination, in one viewport, one of them promising an action it does not perform.

### Twelve root causes convert most of the list

Each of these is one change that fixes many pages. This is where the work is.

| # | Root cause | Fix once | Converts |
|---|---|---|---|
| 1 | `NavItem.permissions` is declared and never read | honour it in `shell-data.ts` | 11 nav items, all areas |
| 2 | 4 of 8 frames expose no `can()` | copy `RegisterFrame`'s context | 65 ungated controls, 35 pages |
| 3 | `areaOf()` returns `null` for 16 pages, silently → empty sidebar | a `PARENT_AREA` map in `shellData` | /settings ×6, /onboarding ×6, /method, /series |
| 4 | Settings is split across two nav systems, four pages in neither | one Settings NavArea | 6 pages + sign-out |
| 5 | `<Shell>`'s `aside` / `userActions` slots are never filled | render sign-out inside `<Shell>` | 131 pages, all 24 roles |
| 6 | No action returns a "next" target | add `next` to the ok state | onboarding ×5, every wizard |
| 7 | Eligibility is checked in the transaction, not at the gate | a `sellerEligibility()` preflight | the 8-step wizard, RFQ, quotes |
| 8 | 63% of enum glosses are the enum | rewrite them + a lint | 254 chips |
| 9 | Refusals name the rule, not the remedy | an `action` prop on `<Refusal>` | 184 refusal strings |
| 10 | No confirmation primitive is in use — `dialog.tsx` is imported only by `command.tsx` | wire it | 27 irreversible actions |
| 11 | No form echoes submitted values back | thread `values` through action state | ~153 form instances |
| 12 | 8 appearances of "submit" | one `<SubmitButton>` | 142 clickables |

### What is already right — do not break it

Worth saying plainly, because a rewrite would cost these:

- **Turkish parity is perfect.** 4,016 keys in each locale, zero missing, zero extra. The 29
  identical strings are proper nouns and codes.
- **Area gating is correct.** `AREAS_BY_ROLE` genuinely hides an area a seat may not enter,
  and `authedShellData` applies it. The failure is one level down, at the item and the control.
- **Server-side enforcement is sound.** Every refusal in this document is correctly refused
  by the server. The defect is entirely that the interface promised first.
- **`RegisterFrame` and `IndexFrame` already do affordance honesty properly** — 27 pages use
  their `can()`. The pattern does not need inventing, only applying.
- **`MarketFrame` already handles the `/signatures` area hole** (`market-frame.tsx:96`). It is
  the model for root cause 3.
- **`components/index/action-form.tsx` renders all four states** — idle, pending, ok, refused.
  It is the reference the other form wrappers should follow.

---

## Contents

- **[Dishonest affordances & late failure](#dishonest-affordances-late-failure)** — 13 findings (3 blocker) · #1–13
- **[Navigation & information architecture](#navigation-information-architecture)** — 12 findings (2 blocker) · #14–25
- **[Hub pages, button sprawl & duplicate entry points](#hub-pages-button-sprawl-duplicate-entry-points)** — 12 findings (3 blocker) · #26–37
- **[Task flows, wizards & reversibility](#task-flows-wizards-reversibility)** — 11 findings (4 blocker) · #38–48
- **[Onboarding, first run & discoverability](#onboarding-first-run-discoverability)** — 10 findings (2 blocker) · #49–58
- **[Forms, state coverage & system status](#forms-state-coverage-system-status)** — 11 findings (2 blocker) · #59–69
- **[The action surface — what you can actually do](#the-action-surface-what-you-can-actually-do)** — 15 findings (2 blocker) · #70–84
- **[Vocabulary, labels & comprehensibility](#vocabulary-labels-comprehensibility)** — 9 findings (2 blocker) · #85–93
- **[Consistency & duplicated patterns](#consistency-duplicated-patterns)** — 13 findings (2 blocker) · #94–106
- **[Screen density & visual hierarchy](#screen-density-visual-hierarchy)** — 10 findings (2 blocker) · #107–116
- **[Mobile & responsive](#mobile-responsive)** — 10 findings (3 blocker) · #117–126
- **[Turkish & locale correctness](#turkish-locale-correctness)** — 9 findings (0 blocker) · #127–135
---

## The 27 blockers, in one list

Ordered as they appear below. Each links to its full entry.

**Four of these are the same defect found twice** by auditors working independently, which I
have left in rather than silently merging, because each pair reached it from a different
direction and the two write-ups do not say the same thing. **#2 and #10** are both the
four-eyes lift; **#3 and #11** are both the wizard's step-8 finality refusal; **#4, #7 and
#22** are three views of the Settings island; **#6 and #17** are both the missing sign-out.
So: **27 entries, about 22 distinct defects.**

| # | Defect | Anchor |
|---|---|---|
| 1 | The desk, compliance and provider frames expose no permission predicate at all, so every decision control in those three areas renders for every seat that can enter the area | `components/compliance/frame.tsx:10` |
| 2 | The "Approve lift" button on /compliance/ladder passes a sanction_event id where a four_eyes_action id is required, so it refuses for every user in every state — and all three four-eyes stages render at once | `app/[locale]/(staff)/compliance/ladder/page.tsx:85` |
| 3 | The listing wizard walks the seller through all eight steps and only at "Sign & submit" refuses `finality_ack_missing` — a tenant-level fact true before step 1, for which the page already has a field it hardcodes to false | `lib/actions/market-seller/wizard.ts:673` |
| 4 | Four of the six Settings pages have no entrance anywhere in the product — and the app's only sign-out button is on one of them | `components/auth/settings-frame.tsx:38` |
| 5 | /market/matches — the buyer's own deal blotter — is in no sidebar, no ⌘K and has no route constant; its label was authored and never wired | `lib/nav/market.ts:24` |
| 6 | There is no sign-out control anywhere in the signed-in shell; the only one lives on a page nothing links to | `components/app/shell.tsx:88` |
| 7 | Five real pages have no entry point anywhere in the product — /settings/{org,members,roles,security} is a closed island and /index/series is orphaned | `components/auth/settings-frame.tsx:38` |
| 8 | The weekly review shows four Edit buttons to six of the eight roles that can open it; the refusal arrives only after they have typed a number and hit Save | `app/[locale]/(staff)/desk/page.tsx:105` |
| 9 | Onboarding has no forward path and no exit — a new seller is stranded on step 1 | `components/app/stepper.tsx:44` |
| 10 | The four-eyes lift on /compliance/ladder can never be approved — the wrong entity's id is passed, and all three stages render at once | `app/[locale]/(staff)/compliance/ladder/page.tsx:85` |
| 11 | The 8-step listing wizard refuses at step 8 on an onboarding acknowledgement it never checks at step 1 | `lib/actions/market-seller/wizard.ts:673` |
| 12 | /market/rfq/new gates nothing — an ineligible buyer runs a whole RFQ cycle and is refused only at Accept | `app/[locale]/(customer)/market/rfq/new/page.tsx:20` |
| 13 | Onboarding cannot be advanced by clicking — the button says "Save and continue" and nothing continues, and the next step is rendered as a disabled span | `components/app/stepper.tsx:45` |
| 14 | /onboarding has no entry point anywhere in the signed-in product — a user who leaves it mid-way can never get back, and is never told it is unfinished | `components/app/shell-data.ts:53` |
| 15 | Six buyer-side forms mint their idempotency key from `useId()`, which is identical for every user, so the first submit replays another tenant's stored response | `app/[locale]/(customer)/market/nda/nda-form.tsx:13` |
| 16 | React 19 resets every form on submit and no form echoes the submitted values back, so any refusal silently wipes the user's answers — including a 12-answer legally-operative provenance declaration and a 55-control commitment record with a file upload | `components/market/declaration-form.tsx:63` |
| 17 | Impersonation is a one-way door: "Stop impersonating" has no UI, and the shell has no sign-out either | `lib/actions/auth/impersonate.ts:47` |
| 18 | The affordance-honesty pattern is implemented in 2 areas of 8 — 42 of 48 seated action pages show controls to seats that cannot use them | `components/desk/desk-frame.tsx:54` |
| 19 | 60% of the product's enum "glosses" are the code itself, so the one mechanism built to translate jargon translates nothing | `messages/en/transfers.json:1` |
| 20 | 85% of refusal messages tell the user only what failed, never what to do — and every refusal box prints an internal document citation the user cannot look up | `components/app/refusal.tsx:44` |
| 21 | "Submit this form" has eight different appearances; the accent-outline button is copy-pasted verbatim into five files and the design-system Button is used by only 19% of clickables | `components/desk/desk-form.tsx:88` |
| 22 | Settings has no home in any menu: four of its pages are reachable only from each other, while two /settings/* URLs live in the Register sidebar and render Register chrome | `components/auth/settings-frame.tsx:37` |
| 23 | Every number carries up to 11 provenance facts under it; the Register hub renders 42 of them at once | `components/figure/figure.tsx:117` |
| 24 | The seller's listing board is 15 columns wide — ~2.0k px of declared width against 984px of content at 1280px — and horizontally scrolls even on a 1920px monitor | `app/[locale]/(customer)/market/listings/page.tsx:109` |
| 25 | The app header overflows every phone by ~217px, so all 131 pages scroll sideways and the theme switch falls off the sticky bar | `components/app/shell.tsx:103` |
| 26 | Two nested overflow containers: the scroll region announced as "Table, scrollable" is not the one that scrolls, and every scrollHeight table loses its sticky column headers | `components/app/data-table.tsx:156` |
| 27 | The deal board renders 9 lanes at 34px each on a phone and overflows the page with no scroll container | `components/app/kanban.tsx:105` |

---

## Dishonest affordances & late failure

Your defect classes 3 and 4. A control is offered to someone who cannot use it, or the refusal arrives at the end of a flow when it was knowable at the start.

*13 findings — 3 blocker, 8 major, 2 minor*

### 1. The desk, compliance and provider frames expose no permission predicate at all, so every decision control in those three areas renders for every seat that can enter the area

🔴 BLOCKER · CONFIRMED · `components/compliance/frame.tsx:10`

**Scope** — 65 ungated controls is exact. Corrections: 31 of 131 pages carry can() (34 app/ files incl. 3 route.ts); 171 permission-carrying server actions; /desk is the landing page for 5 of 8 desk-area seats.

**You see** — An `officer_ceo` seat opens /desk/pipeline and sees Attest, Consent-precheck and Reject on every listing row; it holds none of `desk.listing.attest|precheck|reject` (PERMS gives officers only STAFF_READ + halts), so each click returns a red `permission_denied` panel. A `desk` seat opens /compliance/kyb/[orgId] and sees Approve / Defer / Reject KYB; it holds `compliance.read` only, so all three refuse. A `provider_viewer` opens /provider/executions/[sliceId] and gets the full three-checkbox Confirm-execution form; it holds `provider.read` only. On /desk (the landing page 6 of 8 desk seats see first) all four ManualMetricEditor fields need `desk.lead.write`, which `ops_admin`, `compliance`, …

**Why wrong** — `AREAS_BY_ROLE` is coarse (8 roles share the desk area, 8 share compliance, 3 share provider) while `PERMS` is fine-grained, and nothing bridges the two at render time. `RegisterFrame` and `IndexFrame` both publish a `can(p)` helper on their page context and 27 pages use it; `DeskFrame`, `ComplianceFrame`, `ProviderFrame` and `AdminFrame` have no such prop, so no page in those areas can gate even if it wanted to. The refusal is correctly enforced server-side — the bug is entirely that the interface promises the action first.

**Fix** — Give DeskFrame, ComplianceFrame and ProviderFrame the same context object RegisterFrame/IndexFrame already return — a `deskContext()` / `complianceContext()` / `providerContext()` that resolves the session once and exposes `can(p: Permission)` — then wrap each control site in it, exactly as app/[locale]/(staff)/desk/executions/[sliceId]/page.tsx:56-57 already does for two of its four controls. Where hiding would leave an empty column, render the read-only fact plus one line naming the role that owns the action (the pattern app/[locale]/(staff)/desk/matching/[listingId]/page.tsx:85-95 already …

### 2. The "Approve lift" button on /compliance/ladder passes a sanction_event id where a four_eyes_action id is required, so it refuses for every user in every state — and all three four-eyes stages render at once

🔴 BLOCKER · CONFIRMED · `app/[locale]/(staff)/compliance/ladder/page.tsx:85`

**Scope** — Unchanged, except the comparison set: 4 four-eyes surfaces exist and 3 of them stage correctly.

**You see** — A `head_compliance` seat on /compliance/ladder sees a suspended tenant with three buttons stacked — Request lift, Approve lift, Apply lift — before anything has been requested. "Approve lift" never works: it returns `not_found` no matter who clicks it or what state the lift is in. "Apply lift" returns `four_eyes_not_requested` until the other two have been done in order. The seat has no way to learn the order except by clicking and being refused.

**Why wrong** — `openLift` is a row from `compliance.sanction_event` (lib/queries/compliance/ladder.ts:35-36 `select e.id ... from compliance.sanction_event e`). `ApproveLiftForm` declares its prop as `fourEyesActionId` and submits it to `approveLadderLiftAction` → `approveFourEyesHandler`, which does `select requested_by, approved_at from ops.four_eyes_action where id = ${input.fourEyesActionId}` and `if (!row) throw new Refused('not_found')`. A sanction_event id is never a four_eyes_action id, so the lookup can only miss. Separately, rendering Request/Approve/Apply simultaneously teaches nothing about a sequence the server strictly enforces.

**Fix** — Load the open `ops.four_eyes_action` for `sanction_event:<id>` in `ladderEvents` (as `pendingPayoutChanges` already does for payouts) and render exactly one stage per row from that row's state: no four-eyes row → Request only; requested and `approvedAt === null` → Approve only, passing the real `fourEyesActionId`; approved → Apply only. Suppress Approve when `requestedBy === session.userId` and say why in its place.

### 3. The listing wizard walks the seller through all eight steps and only at "Sign & submit" refuses `finality_ack_missing` — a tenant-level fact true before step 1, for which the page already has a field it hardcodes to false

🔴 BLOCKER · CONFIRMED · `lib/actions/market-seller/wizard.ts:673`

**Scope** — Every listing a `signing_officer` creates in a tenant that has not signed the finality acknowledgement — the full 8-step path (commitment, slice, provenance, attestation poll, corridor, sanctions screen, consent precheck, sign), including an external attestation poll, a corridor computation and a sanctions screen that all write rows.

**You see** — A `signing_officer` picks a commitment, sizes the slice, files the provenance declaration, polls attestation, computes the corridor, passes the sanctions screen, passes the consent precheck, reads the schedule review, ticks the confirm box, presses "Sign & submit" — and gets "finality acknowledgement missing". Nothing earlier on the page mentioned it, and the wizard offers no link to where it is signed.

**Why wrong** — The check is `select exists (select 1 from core.acknowledgement where tenant_id = core.current_tenant() and kind = 'finality')` — one row on the tenant, readable on the first render of /market/listings/new. The wizard page even declares a `finality` field on its draft object and sets it to the literal `false`, then never reads it: the slot where the preflight was meant to live is present and empty.

**Fix** — Read the finality acknowledgement in the same `asSeller` block that already loads `seller`, `options` and `draft`, store it on `draft.finality`, and at step 1 render the wizard behind an EmptyState naming the acknowledgement and linking to where it is signed — the shape `marketGate`'s KYB-tier branch already uses at market-frame.tsx:56-64 (`sentence={t('gate.tier', …)} action={{ label: t('gate.tierAction'), href: routes.onboarding.kyb }}`).

### 4. `preflight()` was built so a page could ask "can this move be made?" before rendering the button, and it has zero callers

🟠 MAJOR · OVERSTATED · `lib/actions/lifecycle/guards.ts:432`

**Scope** — 3 grep hits (2 comments + the definition), not 4. Zero call sites is correct.

**You see** — A desk seat on /desk/executions/[sliceId] sees the Confirm-execution form because `detail.state === 'consented'`, fills in three checkboxes and the buyer's provider reference, submits, and only then learns the execution window closed or the attestation re-poll failed — conditions `sliceGuards` could have evaluated read-only before the form was drawn.

**Why wrong** — The module's own header documents the intent: a preflight "can answer 'can this move be made?' without attempting it, which is how a page decides whether to render the button at all." The function is implemented, exported, read-only (`select * from market.listing where id = ...` with no `for update`), and returns every failing guard with its reason code — exactly the data a page needs to show the blocker instead of the button. Nothing calls it, so every guard becomes a post-click refusal.

**Fix** — Call `preflight(tx, kind, id, to, actorRole)` in the server component that renders each transition control and pass the `GuardResult[]` down. Where every guard passes, render the button; where one fails, render the guard's reason sentence in its place. `/market/browse` already does the equivalent for buyer eligibility (browse/page.tsx:40 `eligibilityFor` → 86 `elig.eligible ? <BidButton…> : <span>…`), and `/desk/matching` for candidate eligibility (matching/[listingId]/page.tsx:85-99) — this makes the same treatment available to the lifecycle.

### 5. The deal Kanban's ← arrow is enabled on every card outside the first lane, but `canAdvance` is forward-only, so backward moves always refuse

🟠 MAJOR · CONFIRMED · `components/app/kanban.tsx:115`

**Scope** — 8 lanes on /desk/deals. The ← arrow is live on every card in lanes 2-8 (7 of 8 lanes) and always refuses. The → arrow also always refuses from `realised` (lane 7 → `closed_lost`). Only the → arrow from lanes 1-6 can ever succeed, and even that refuses into `engaged` without a frozen baseline.

**You see** — A `desk_lead` on /desk/deals clicks ← on a deal sitting in `qualified` to move it back to `identified`. The card does not move; a red "Move refused: stage_not_forward" line appears under it. The arrow looks and behaves identically to the working → arrow — same border, same hover, not dimmed — so nothing distinguishes a move that can succeed from one that cannot.

**Why wrong** — `Kanban` derives arrow availability from the column index alone (`ci > 0`, `ci < columns.length - 1`) and knows nothing about the transition rule. The rule is a pure function, `canAdvance(from, to)`, exported from the very module the page already imports (`lib/queries/desk/deals.ts:16` re-exports `stageOrder, canAdvance, …` and the page imports `stageOrder` from it). The component even has a `disabled` treatment already wired for the null case — `disabled:cursor-default disabled:opacity-40` — so the honest rendering is one prop away.

**Fix** — Add a `canMove?: (cardId: string, toColumnId: string) => boolean` prop to `<Kanban>` and null out `onLeft`/`onRight` when it returns false, so the existing `disabled:opacity-40` styling does the explaining. `<DealBoard>` passes `(id, to) => canAdvance(dealsById[id].stage, to as DealStage)`.

### 6. The circuit-breaker halt form offers all seven halt scopes to every compliance seat, and five of them refuse after the operator has typed the trigger narrative

🟠 MAJOR · OVERSTATED · `components/compliance/halts-decision.tsx:14`

**Scope** — One form, seven options, eight roles that can reach it. head_compliance holds 6 of 7 (no halt.all); no role holds all seven.

**You see** — A `compliance` seat on /compliance/halts during an incident picks scope `all` from the dropdown, types the trigger narrative into the required textarea, presses Halt — and gets `permission_denied`. `compliance` holds only `halt.seller` and `halt.settlement_run`; `index_publication`, `provider_listings`, `instrument_listings`, `secret_reads` and `all` are all dead for that seat. This is the product's emergency stop, and it is the control least able to afford a wasted round trip.

**Why wrong** — `HALT_SCOPES` is a module-level literal in a `'use client'` component, so the option list cannot vary by session. The server already owns an exact scope→permission map (`HALT_PERMISSION` in halts.ts:20-28), and `guarded()` is deliberately called with `permission: null` so the handler can assert the scope-specific verb — meaning the per-scope answer is computed on the server and simply never sent to the form. Compare /compliance/payouts and the index area, which fold the same kind of precondition into the render decision.

**Fix** — Have the /compliance/halts page compute `HALT_SCOPES.filter((s) => can(session, HALT_PERMISSION[s]))` on the server and pass the allowed list into `<HaltForm scopes={…}>`. If the list is empty, render the halt section as a read-only note naming `head_compliance` and the officers instead of an unusable form.

### 7. Re-entering the wizard's slice step on an existing draft displays a listing cap computed from zeros, so the seller is shown a number that is too large and refused against the real one

🟠 MAJOR · CONFIRMED · `app/[locale]/(customer)/market/listings/new/page.tsx:140`

**Scope** — Unchanged. Stepper anchor is :45, not :47-49.

**You see** — A `signing_officer` who has already listed 300 units against a commitment clicks "Slice" in the wizard's step rail to change the size. The panel reads Attested 500 · Already listed 0 · Delivered 0 · Cap 500. They type 400 and submit, and get `listing_cap_exceeded` with detail `200`. The page showed them a cap it had not computed.

**Why wrong** — `capInputs()` is called only in the branch where no draft exists. The other branch returns `cap: null`, and the slice step then falls back to `'0'` for both subtractions — which is not a missing figure but a wrong one, because `listingCap(attested, 0, 0)` returns the full attested remainder. A blank or a "not computed" marker would be honest; a confident number that the next click contradicts is not.

**Fix** — Call `capInputs(tx, listing.commitmentId, listingId)` in the draft branch too — the function already takes an `excludeListingId` parameter for exactly this case — and bind the units input's `max` to the computed cap so the browser refuses before the server has to.

### 8. "New listing" is offered from three places in the market area to four seats that cannot create a listing, and the destination page's only content is a refusal

🟠 MAJOR · CONFIRMED · `app/[locale]/(customer)/market/page.tsx:79`

**Scope** — 4 ungated in-page entry points (market:79, market:106, listings:85, listings:91) + a resume link + a sidebar item + a command-palette entry whose declared permission filter is never applied. 4 of the 5 market roles lack listing.create is correct.

**You see** — A `finops` seat signs in, lands on /market, and the single accent-bordered button in the page header says "New listing". Clicking it loads /market/listings/new, which renders one red Refusal panel — "signing officer only" — and nothing else. The most prominent control on the seat's landing page exists only to say no.

**Why wrong** — The destination page already resolves the exact answer (`can(gate.session, 'listing.create')`) and has the session in hand; the origin pages have the same session through the same `marketGate` and simply do not ask. This is the founder's defect class 4 in its purest form — the eligibility test is at the far end of the link rather than at the link.

**Fix** — Hoist the same `can(gate.session, 'listing.create')` into market/page.tsx and market/listings/page.tsx and render the link only when it is true; for the other seats replace the empty state's action with the sentence naming the signing officer. The same treatment applies to /market/rfq's "New RFQ" header link (rfq/page.tsx:54, `rfq.create` = `buyer_officer` only).

### 9. Four-eyes approval buttons render to the person who filed the request, so the requester is invited to approve their own action and refused for it

🟠 MAJOR · OVERSTATED · `app/[locale]/(staff)/compliance/halts/page.tsx:73`

**Scope** — 4 compliance four-eyes approve surfaces covering 3 of the 6 FOUR_EYES_PERMISSIONS verbs; none compares requester to viewer.

**You see** — A `head_compliance` seat clicks "Request restore" on an open halt. The page revalidates and the same panel now shows "Approve restore" to that same person, one line under "Halted by <their own name>". Clicking it returns `four_eyes_same_person`. The panel even prints the requester's name (payouts/page.tsx:60 `{t('payouts.requestedBy')} {p.requestedByName ?? '—'}`) — it has the fact and does not use it.

**Why wrong** — The separation-of-duties rule is the point of the control, so it is the one rule the interface should express rather than enforce after the fact. The distinct-approver check lives in `approveFourEyesHandler` and is documented as step 2 of a two-step protocol; the requester's identity is already loaded into the row the page renders, so the comparison costs nothing.

**Fix** — Return `requestedByUserId` from `halts()`, `pendingPayoutChanges()` and the appeals lift query, and render the Approve control only when `requestedByUserId !== session.userId`; in the requester's own view put the waiting-for-a-second-pair sentence there instead. `requireFourEyes` also rejects an approver carrying the matching `revenue_owner:*` tag (lib/auth/access.ts) — that tag is on the session too and should gate the same control.

### 10. /settings/security offers every seat "Change password" and "Revoke other sessions" for their own account, but both actions demand an org-administration verb only `owner` and `admin` hold

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/settings/security/page.tsx:90`

**Scope** — 8 ungated permission-carrying controls across settings (11 controls, 1 can() gate, 2 controls needing no permission). 6 of 8 customer roles affected is correct; a signed-out reset path does exist.

**You see** — A `viewer` seat opens /settings/security, types their current and new password, submits, and is told `permission_denied`. There is no other place in the product to change a password. The same seat on /settings/org gets a working-looking organisation-name form that refuses, and on /settings/members gets an Invite form, per-row Change-role selects and Remove buttons that all refuse.

**Why wrong** — Two faults compound. The rendering fault: `SettingsFrame` gates on organisation type and never on permission, so all four tabs render fully for every customer seat. The modelling fault underneath: changing your own password and revoking your own sessions are self-service acts mapped onto `settings.security.write`, an org-administration verb — so even a correct `can()` gate would leave six roles with no way to perform them.

**Fix** — Two changes. (1) Move `changePasswordAction` and `revokeOtherSessionsAction` to `permission: null` — they act on `session.userId`, which is its own authorisation, the same treatment `signOutAction` and `setActiveOrganizationAction` already get in that registry. (2) Give `SettingsFrame` the `can(p)` helper `RegisterFrame` publishes and wrap the org form (`settings.org.write`) and the four member controls (`settings.members.write`), replacing them with the read-only values plus one line naming the owner/admin seat.

### 11. There is no convention for an unavailable action: hiding, disabling and post-click refusal are mixed, and the same file uses two of them on adjacent controls

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/desk/executions/[sliceId]/page.tsx:56`

**Scope** — 53 can() in 36 files (31 pages, 3 route handlers, 2 frames); 34 disabled=, of which 20 are pending/pagination and 2 express unavailability; at least 4 distinct treatments in use, not 3.

**You see** — On one screen — /desk/executions/[sliceId] — an `ops_admin` seat sees the Confirm-execution form and Report-failed-execution form (ungated, both refuse), and below them the Actions panel is simply absent because Settle now and Complete pack are permission-gated. Same page, same session, same kind of restriction, two opposite treatments and no explanation for either. Across the product a user cannot learn any rule: sometimes a control is missing, once it is greyed with a tooltip, usually it is bright and refuses.

**Why wrong** — Affordance honesty is a property of the whole surface, not of individual buttons: a user who is refused once learns to distrust every control, including the ones that work. With hiding as the majority treatment in two areas and refusal as the majority treatment in four, neither signal carries information. There is no shared primitive — no `<Gated>` wrapper, no `unavailable` variant on `SubmitButton` — so each page improvises.

**Fix** — Pick one rule and apply it everywhere: a control the seat can never hold is hidden and replaced by one sentence naming the role that owns it; a control the seat holds but whose row is in the wrong state is shown disabled with the blocking condition as its title. Encode it once — a `<Gated permission={…} owner={…}>` server component wrapping the existing form components — so a new page gets the behaviour by construction rather than by remembering.

### 12. The consent precheck refuses `authority_unknown` at step 7 of 8, on a fact determined by the commitment the seller chose at step 1

🟡 MINOR · CONFIRMED · `lib/actions/market-seller/wizard.ts:641`

**Scope** — Unchanged, but note the step-7 page previews the refusal inline (page.tsx:425,431) rather than hiding it until the click.

**You see** — A `signing_officer` picks a commitment whose provider has no register-verified consent authority, completes six further steps, and at "Consent precheck" is told the authority is unknown. Unlike `class_refused_in_writing` and `under_120_days`, this refusal does not reject the draft, so the listing is left parked at `intake` with no forward move and no stated remedy.

**Why wrong** — `consentAuthorityKnown(tx, rule.provider, rule.instrument)` depends only on the provider and instrument, both fixed by the commitment chosen at step 1 — and step 1 already runs a per-commitment eligibility filter, `commitmentRefusal(cm, rule, today)`, which covers `promotional`, `instrument_unmapped`, `unverified_commitment`, `expired_commitment`, `class_refused_in_writing`, `under_120_days` and `committed_rate_missing`, and disables the radio for each. `authority_unknown` is the one precheck condition left out of that list.

**Fix** — Add the authority lookup to the step-1 option loop (the page already has `rule.provider` and `rule.instrument` there) and extend `commitmentRefusal` with `if (!authorityKnown) return { code: 'authority_unknown' }`, so the commitment is disabled at the point of choice with its reason, like the other seven.

### 13. /market/browse preflights buyer eligibility but not the buyer's permission, so the one page that gets late failure right still shows a Bid button to four seats that cannot bid

🟡 MINOR · CONFIRMED · `app/[locale]/(customer)/market/browse/page.tsx:86`

**Scope** — One control, four roles. `quote.accept` is held by `buyer_officer` alone; `owner`, `admin`, `finops` and `signing_officer` all hold the market area and reach /market/browse (which requires only KYB T1).

**You see** — A `signing_officer` at a T1 tenant with an NDA, a payment method and a provider account on file opens /market/browse, sees Bid on every posted row, enters units, submits — and gets `permission_denied`. The eligibility banner at the top of the page says nothing, because by its own measure the tenant is fully eligible.

**Why wrong** — This page is otherwise the product's best example of the right pattern: it computes the four eligibility conditions server-side, renders a `<Refusal>` naming the missing step, and swaps the button for a dead label. The permission is the one condition left out of the same check — and it is the cheapest of the five to evaluate, being a lookup in a static matrix rather than a query.

**Fix** — Change the condition to `elig.eligible && can(gate.session, 'quote.accept')`, and when the permission is what is missing render a line naming the buyer officer rather than the generic dead label — so the page's existing, correct vocabulary covers the fifth condition too.


---

## Navigation & information architecture

Which menu owns what, and what has no menu at all.

*12 findings — 2 blocker, 6 major, 4 minor*

### 14. Four of the six Settings pages have no entrance anywhere in the product — and the app's only sign-out button is on one of them

🔴 BLOCKER · OVERSTATED · `components/auth/settings-frame.tsx:38`

**Scope** — 4 orphan pages confirmed; 0 inbound links across 105 static under-locale routes (not 106); 0 of 81 nav items (81 is exact); 16 of 24 roles hard-refused (not 14); 2 SignOutButton call sites in the app, not 1

**You see** — An `owner` seat signed in on /register has no way to reach Members, Roles, Org or Security: they are in no sidebar group, no ⌘K entry and no area tab. Because `SignOutButton` lives only on /settings/security (line 74), no seat in the product can sign out without typing a URL — and a `desk`, `compliance`, `ops_admin`, `provider_*`, `index_*` or `reader` seat that types it is refused by `customerOnlyGate`, so those 14 roles have no sign-out at all.

**Why wrong** — The four pages exist only as entries in a private `TABS` array inside the frame that renders them, so the tab strip is visible only once you are already on one of the four. `lib/nav/register.ts:44-46` files just two of the six settings routes (billing, payout) under Register → Governance, and `lib/routes.ts:60-68` declares a `settings.root` ('/settings') that has no `page.tsx` at all — so trimming the URL to /settings is a 404. A `nav.groups.settings = 'Settings'` label was authored in `messages/en/nav.json` and never used by any registry: the Settings group was planned and then dropped, leaving its pages stranded.

**Fix** — Add a Settings NavArea (or, cheaper, a fifth register nav group) carrying all six settings routes, and delete the private `TABS` array so there is one list. Independently, pass a sign-out control into `<Shell>`'s existing `userActions` slot from the shell itself so it is present on every page for every org type — it must not depend on a customer-only route.

### 15. /market/matches — the buyer's own deal blotter — is in no sidebar, no ⌘K and has no route constant; its label was authored and never wired

🔴 BLOCKER · CONFIRMED · `lib/nav/market.ts:24`

**Scope** — 1 page (+1 detail page) reachable only by a per-row link from 6 other screens; the Buy group carries 4 of the 5 buyer surfaces; 10 authored `market-buyer.nav.*` labels × 2 locales = 20 strings referenced by zero code

**You see** — A `buyer_officer` seat — whose landing area IS the market (`AREAS_BY_ROLE.buyer_officer: ['market','register']`) — has no way to ask "show me every slice I am party to". The Buy group offers Browse, Requests, Payment method, NDA and stops. The only route to /market/matches is to first find an individual slice on /market, /market/invoices, /market/settlements or a listing detail and click its instrument code; there is no list-level entrance.

**Why wrong** — The page was built and then never registered. It is the only page in the product whose path is a hand-typed string rather than an entry in `lib/routes.ts` — which the route map's own header forbids ("Components never write a path string; they import from here") — so it is invisible to `staticRoutes()`, to the ⌘K palette (built from `NAV` in shell-data.ts:53-59), and to the e2e route sweep. Its sidebar label was even written and left dangling.

**Fix** — Add `matches: '/market/matches'` to `routes.market` in lib/routes.ts, replace both `MARKET_MATCHES_LIST` constants with it, and add `{ labelKey: 'market-common.nav.matches', href: routes.market.matches }` as the first item of the Buy group — it is the buyer's equivalent of the seller's Listings and belongs above Browse, not absent.

### 16. areaOf() returns null for 16 real pages, and every consumer degrades to an empty sidebar with no highlighted tab; two frames patched it locally, the rest did not

🟠 MAJOR · OVERSTATED · `components/app/shell-data.ts:39`

**Scope** — 16 pages fall outside AREAS, but only 12 actually render the empty rail: /settings/{org,members,roles,security} 4, /onboarding/* 6, /method 1, /series/[id] 1. /signatures ×2 is covered by MarketFrame's patch and /settings/{billing,payout} by RegisterFrame's. 3 of 5 frames unpatched, not 2 — OnboardingFrame is the unnamed third

**You see** — An `owner` seat on /settings/org sees the header tab strip with Register and Market both un-highlighted (no "you are here" anywhere on the page) and a completely empty left rail in production — 232px of blank panel above the signed-in block. Same on /settings/members, /settings/roles, /settings/security and on the public /series/[id] page.

**Why wrong** — `areaOf()` matches a pathname only against the eight `AREAS` roots, so any page outside them yields `null`, `NAV.find(n => n.key === null)` yields `undefined`, and `nav` is silently `[]`. There is no fallback in the shared builder — each frame has had to discover the hole and patch it by lying about `current`, which two did and three did not. The failure is silent: no type error, no warning, just a blank rail.

**Fix** — Move the fallback into `shellData()` itself: add a `PARENT_AREA: Record<string, AreaKey>` mapping the non-area prefixes (/settings, /signatures, /onboarding) to their owning area, resolve `area` through it before the `NAV.find`, and keep `current` for the per-item highlight. Then delete the two local patches so there is one rule.

### 17. Every signed-out shell renders all eight area tabs, including on the one page the product calls public

🟠 MAJOR · CONFIRMED · `lib/queries/auth/shell.ts:69`

**Scope** — 4 signed-out Shell render paths (series/[id]/page.tsx:45, (index)/layout.tsx:35, method/page.tsx:107, dev/components/page.tsx:85); 8 tabs shown, 0 of which a signed-out visitor may open

**You see** — A stranger opening /en/series/TE.GPU.EU.D2.90D — the page whose own docstring calls it "the only page in the product a stranger can open" — sees a header strip reading REGISTER · MARKET · DESK · COMPLIANCE · INDEX · PROVIDER · ADMIN · REGULATOR. Every one of the eight leads to a sign-in prompt or a refusal. The same strip appears to a signed-out visitor at /index and /method.

**Why wrong** — `authedShellData` short-circuits on a null session and hands back `shellData`'s unfiltered list of all eight areas — the P0 placeholder behaviour, which was correct only while there was no session layer. The result publishes the venue's entire internal org chart (that there is a Desk, a Compliance function, an Admin console, a Regulator seat) to anyone with the URL, and gives a first-time visitor eight dead controls as their first impression of the product. `AREAS_BY_ROLE` deliberately hides areas a seat may not enter — "a visible Index tab on a desk seat is an invitation to try" — and the null-session path is the one case where that rule is not applied.

**Fix** — Change line 69 to `if (!session) return { ...base, areas: [], palette: publicPalette }` — a signed-out shell shows the wordmark, locale and theme and nothing else. For the public series page, render it outside `<Shell>` entirely, with its own minimal public chrome.

### 18. /index/series is unreachable, duplicates the /index overview's own table, and highlights the wrong sidebar item while you are on it

🟠 MAJOR · CONFIRMED · `app/[locale]/(index)/index/series/page.tsx:25`

**Scope** — 1 orphan page; `routes.index.seriesList` has 0 references outside lib/routes.ts:135; the index nav's 11 items cover 11 of the area's 14 pages

**You see** — An `index_admin` seat cannot reach /index/series from anywhere — it is in neither of the Publication or Governance groups, and the ⌘K palette is built from the same registry. If they do type the URL, the sidebar highlights "Overview" as the current page, and the table they are shown is the same series table already rendered on /index under the same heading key.

**Why wrong** — The page passes its parent's route as `current`, so the rail's "where am I" indicator points at a different page than the one on screen — the exact failure `components/app/shell.tsx:11-14` says was fixed ("THE ACTIVE ITEM WAS INVISIBLE... With 131 routes, 'where am I' was answered by a difference you cannot see"). And it renders `seriesRows`/`seriesColumns` under `t('overview.seriesHeading')` — the same component, same query and same heading as the overview — so even reached, it tells the user nothing new.

**Fix** — Either delete the page and keep the series table on /index, or make it the real home for series (remove the duplicate section from /index, add `{ labelKey: 'index.nav.series', href: routes.index.seriesList }` to the Publication group, and pass `current={routes.index.seriesList}`). Do not ship both.

### 19. "Instruments" is two different sidebar items in two different areas, both editing the same table

🟠 MAJOR · CONFIRMED · `lib/nav/desk.ts:35`

**Scope** — 2 nav items with the identical rendered label 'Instruments' over `market.instrument_rule`; 1 role (ops_admin) sees both simultaneously; a third item, 'Instrument list rates', sits 2 rows below one of them

**You see** — An `ops_admin` seat — the only seat holding both `desk.instrument_rule.write` and `admin.instruments` — sees a sidebar item called "Instruments" under Desk → Reference and another called "Instruments" under Admin → Market. Both open a board of instrument-region rules with a price-mode change form. Nothing on either page says which one is canonical or what the other is for. A plain `desk` seat sees the Desk one and holds neither write verb, so its form always refuses.

**Why wrong** — One resource has two homes with one name. The user cannot form the rule "instrument rules live in X", so every visit is a guess, and a change made on one page silently reappears on the other. `lib/nav/desk.ts` additionally files it under a group called "Reference" alongside "Consent authorities" and "Providers" — counterparty registries, not reference data — so the group label does not narrow the guess either.

**Fix** — Keep one. `admin.instruments` is `ops_admin`'s alone and the admin page already carries the bitemporal write path, so delete `/desk/instruments` and its nav item, and if desk seats need to read the rules, link to the admin page from `/desk/reference/instrument-rates` rather than duplicating the board. Rename the desk 'Reference' group to something that covers authorities and providers — e.g. 'Counterparties' — or split them out.

### 20. Register's "Governance" group is audit + billing + payout, and Billing and Payout are the only two of six Settings pages given a home there

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:42`

**Scope** — 1 group, 3 items, 2 of which are `routes.settings.*`; the other 4 settings routes live behind an unrelated tab strip that does not list these two

**You see** — An `owner` seat looking for the company's billing tier goes to Register → Governance and finds it next to the audit trail. On /settings/billing the left rail is the Register rail — Org, Members, Roles and Security appear nowhere. Then on /settings/org the rail is empty and Billing and Payout appear nowhere. The two halves of Settings are mutually invisible, and neither page's chrome hints the other half exists.

**Why wrong** — "Governance" is being used to mean three unrelated things: an immutable audit chain, a subscription price, and a bank destination. A user cannot predict what is in a group whose label covers all three, and the group's own contents prove the label was chosen to justify the leftovers rather than to describe them. `register/frame.tsx`'s comment concedes the routes do not belong there — "Settings routes sit outside the Register area in lib/routes.ts; they still read as part of it" — a rationalisation for a filing decision the URL already contradicts.

**Fix** — Create one Settings destination holding all six pages (org, members, roles, security, billing, payout) and remove billing/payout from the register nav. Rename the remaining register group from 'Governance' to 'Audit' since the audit trail is all that is left in it.

### 21. The sidebar group labelled "The four numbers" contains five items, and the fifth is not one of the four numbers

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:23`

**Scope** — 1 group, 5 items where the label promises 4; both locales ('The four numbers' / 'Dört sayı')

**You see** — Any customer seat on /register reads a group heading that says there are four numbers, then counts five rows under it: Committed position, Consumption, Stranding, Effective price, Lease screen. There is no way to tell from the rail which four the heading means, so the one grouping in the product that promises a mental model immediately breaks it.

**Why wrong** — The product's own brief fixes the four: ① position, ② consumption, ③ stranding, ④ price — and lists `lease` separately as a verdict screen with its own framework column and finance-review action. Putting the lease screen inside a numbered set it is not a member of is worse than an unlabelled group: a reader who trusts the heading will assume the lease screen is a number and look for a figure that is not there.

**Fix** — Move `lease` out of the group — either into the Overview group beside Reports, or into its own one-item group labelled 'Lease' — leaving exactly the four numbered screens under 'The four numbers'.

### 22. The eight-tab area strip is a navigation level no seat ever experiences as eight; for 11 of 24 roles it is a single permanently-current tab that does nothing

🟡 MINOR · OVERSTATED · `lib/queries/auth/shell.ts:30`

**Scope** — All four counts are exact (8 declared, max 3 for ops_admin, 12 roles see 2, 11 see 1). But the tab is not inert: it is a <Link> to the area root, and `current` is true for every page inside the area, so it navigates whenever the seat is not already on the root — it is a mislabelled 'go to area overview' control, not a dead one

**You see** — A `provider_viewer`, `index_analyst`, `viewer`, `finance`, `engineer` or `reader` seat sees one tab in the header — e.g. PROVIDER — rendered with the accent underline of the current page, next to the wordmark, forever. It is styled as a control and can never do anything. Meanwhile the vocabulary itself is internal: a newcomer handed a seat cannot tell from the words "Register", "Desk" or "Index" which one holds their commitments.

**Why wrong** — An entire top-level navigation tier is being paid for to express a distinction that at most 3 items wide, and for half the roles is zero items wide. The cost is a permanent second level of chrome plus a second decision on mobile (mobile-nav.tsx:45-65 renders the area list as its own section above the rail), for a choice that usually does not exist. The area names compound it: /desk's own first sidebar item is "Weekly review", /compliance's is "Queues", /provider's is "Inbox" — so the tab word and the page word never match.

**Fix** — Render the area strip only when `areas.length > 1`; for a single-area seat show the area name as a plain readout beside the wordmark. Rename the area roots' first sidebar item to the area's own word ("Desk overview", "Compliance overview", "Provider overview") so the tab and the landing page agree, and reserve "Weekly review"/"Queues"/"Inbox" for the page title where the extra specificity helps.

### 23. The Admin area has no sidebar item for its own overview page; the Regulator area spends three nested rows on one word borrowed from the admin namespace

🟡 MINOR · OVERSTATED · `lib/nav/admin.ts:11`

**Scope** — Both structural claims hold (admin: 9 items, 4 groups, zero pointing at routes.admin.root; regulator: 1 area + 1 group + 1 item, both labelKeys under admin.*). But '/admin is reachable only via the ADMIN header tab' is wrong — there are two other routes to it

**You see** — An `ops_admin` seat who clicks Admin → Jobs has no link back to the admin overview: the rail lists Orgs, Users, Instruments, Flags, Mocks, Clock, Jobs, Audit and Demo switch, and nothing for /admin. The only way back is to click the ADMIN header tab, which is not obviously a 'go to overview' control since it is already highlighted. A `reader` seat sees a header tab REGULATOR, a group heading REGULATOR, and one item 'Landing' — three chrome rows to offer one page, with the item named after an internal concept.

**Why wrong** — Every other area's first group opens with its own root (`register.nav.overview → routes.register.root`, `market-common.nav.overview → routes.market.root`, `desk.nav.friday → routes.desk.root`, `compliance.nav.queues → routes.compliance.root`, `index.nav.overview → routes.index.root`, `provider.nav.inbox → routes.provider.root`). Admin is the single exception, so the one consistent rule in the registry has a hole in it. The regulator area meanwhile proves the area tier is wrong for a one-page surface, and its labels living under `admin.nav.*` means a copy edit in the admin namespace silently changes the regulator's chrome.

**Fix** — Add `{ labelKey: 'admin.nav.overview', href: routes.admin.root }` as the first item of the admin `org` group (or a new Overview group), matching every other area. For the regulator, drop the group heading, move the two keys into their own `regulator.*` namespace, and rename 'Landing' to what the page actually shows.

### 24. One destination, three different names: /market/rfq is 'Requests' in the rail, 'Requests for quote' as the page title, and 'RFQ' in an authored-but-unused label set

🟡 MINOR · CONFIRMED · `lib/nav/market.ts:28`

**Scope** — 3 names for 1 route; the same pattern on /market/invoices ('Fee invoices' vs 'Invoices'); 10 dead `market-buyer.nav.*` keys × 2 locales = 20 unused strings; 6 dead `nav.groups.*` keys × 2 locales = 12 more

**You see** — A `buyer_officer` clicks 'Requests' in the sidebar and lands on a page headed 'Requests for quote' at a URL reading /market/rfq — three vocabularies for one thing in one click. On /market/invoices the rail says 'Fee invoices' and the page says 'Fee invoices' but the parallel unused label set says 'Invoices', so the two halves of the market package disagree about the noun.

**Why wrong** — A user builds a map of an app by matching the word they clicked to the word they landed on. When the rail word, the h1 word and the path segment are three different strings, the match never happens and every navigation feels like a new place. The dead `market-buyer.nav.*` block is the proof that two label vocabularies were authored for one sidebar and one of them was abandoned mid-way — including the label for the orphaned Matches page.

**Fix** — Pick one noun per destination and use it in the rail, the h1 and the ⌘K entry — 'Requests for quote' shortened consistently, or 'RFQ' everywhere. Delete the dead `market-buyer.nav.*` and unused `nav.groups.*` blocks from both locales so the next person cannot pick the wrong vocabulary.

### 25. Register's rail promotes a sub-step of Sources ('CSV upload') to a top-level item while the primary 'Connect a source' flow is not in the rail at all

🟡 MINOR · OVERSTATED · `lib/nav/register.ts:36`

**Scope** — routes.register.sourceNew has 4 in-page entry points across 3 other pages, not 8 — the remaining 4 grep hits are the connect flow's own stepper and provider chips, self-links inside /register/sources/new. routes.market.listingNew has 6 in-page links across 4 other pages, not 4

**You see** — An `owner` seat on /register wanting to connect a provider sees 'Sources' and 'CSV upload' as equals in the rail. The main connect flow is only reachable by first opening Sources and clicking the accent button, or by hitting an empty state elsewhere. Meanwhile in the market the same shape of action is filed the opposite way: 'New listing' has a permanent rail slot, 'New request' has none.

**Why wrong** — The rail is meant to answer 'what are the places in this area', not 'what are the actions'. Mixing one create-form (New listing) and one import variant (CSV upload) into a list of destinations, while leaving the two sibling create-forms out, means the rail is neither a list of places nor a list of actions — so the user cannot predict whether a given task has a rail row. That inconsistency is exactly the 'every single thing is a separate button' complaint expressed at the navigation layer.

**Fix** — Take create-forms out of the rail entirely — drop 'New listing' and 'CSV upload' from `lib/nav/market.ts` and `lib/nav/register.ts` — and make each list page carry exactly one primary action button (Sources → Connect, with CSV as a secondary tab or option on that flow; Listings → New listing; Requests → New request). One rule: the rail lists places, the page header carries the action.


---

## Hub pages, button sprawl & duplicate entry points

Your defect classes 1 and 2. Everything is its own button; the same destination has three.

*12 findings — 3 blocker, 7 major, 2 minor*

### 26. There is no sign-out control anywhere in the signed-in shell; the only one lives on a page nothing links to

🔴 BLOCKER · CONFIRMED · `components/app/shell.tsx:88`

**Scope** — 31 `<Shell` grep hits in app/+components/, of which 21 are real render sites (the other 10 are header comments) — the auditor's 21 is right. 0 pass `aside=`; every `aside=` hit in the tree belongs to DeskFrame/MarketFrame/ComplianceFrame/Toolbar, never to <Shell>. 2 SignOutButton call sites, not 1: settings/security/page.tsx:74 and (auth)/waitlist/page.tsx:57 — the waitlist one is pre-approval only, so an approved …

**You see** — A `desk`, `compliance`, `ops_admin`, `provider`, `index_admin` or `reader` seat has no way to sign out of Exchange of AI at all — no menu, no button, no link, in any of the 131 pages. A customer `owner` can only sign out by typing /en/settings/security into the address bar. And after an `ops_admin` clicks Impersonate on /admin/users they are stuck as that user with no exit.

**Why wrong** — Shell declares two slots for exactly this — `aside` ("Header slot after the org switcher: sign-out, impersonation notice") and `userActions` ("Sidebar slot under the signed-in block") — and not one of the 21 callers fills either. The sidebar's signed-in block renders a dead readout: name + role code, nothing clickable. Meanwhile `stopImpersonatingAction` is written, registered in lib/actions/auth/registry.ts:47, and rendered by no component. Sign-out is the one function every user of every role needs and it is the single hardest thing to find in the product.

**Fix** — Pass `aside={<SignOutButton .../>}` from `authedShellData`'s consumers — better, render it inside <Shell> itself from the `user` prop that is already there, so all 21 frames get it for free. Add a "Stop impersonating" banner in the same `aside` slot, gated on the session's impersonation flag, wired to `stopImpersonatingAction`. Move `SignOutButton` out of /settings/security.

### 27. Five real pages have no entry point anywhere in the product — /settings/{org,members,roles,security} is a closed island and /index/series is orphaned

🔴 BLOCKER · CONFIRMED · `components/auth/settings-frame.tsx:38`

**Scope** — 5 of 131 pages unreachable. Reachability BFS from every nav registry item + all 8 area roots, following every `routes.*` and `href="/..."` in every page: /settings/org, /settings/members, /settings/roles, /settings/security, /index/series never get reached. 3 permissions (settings.org.write, settings.members.write, settings.security.write) have no reachable UI.

**You see** — A customer `owner` who wants to invite a colleague, rename the organisation, change a role, or see active sessions has nowhere to click. The Register sidebar's Governance group shows Billing and Payout but not Org, Members, Roles or Security. Those four pages exist, are fully built, and their only navigation is a tab strip they render for each other — you can only reach settings/org if you are already on settings/roles.

**Why wrong** — The settings cluster was split in half by the nav registry. `lib/nav/register.ts:45-46` puts `/settings/billing` and `/settings/payout` into the Register sidebar; the other four settings pages are in no registry, so they are also absent from the ⌘K palette, which is built from `NAV.flatMap` (shell-data.ts:57) and not from `staticRoutes()`. The two halves render different frames and neither shows the other: billing/payout render RegisterFrame (register sidebar, no settings tabs), org/members/roles/security render SettingsFrame whose TABS array omits billing and payout. `/index/series` is the same omission in the Index area — `lib/routes.ts:135 seriesList: '/index/series'` with a page and a …

**Fix** — Add one `settings` NavArea to lib/nav/ with all six pages (org, members, roles, security, billing, payout) and register `/settings` in `AREAS` in lib/routes.ts so `areaOf()` resolves it; add `index.nav.series -> routes.index.seriesList` to lib/nav/index_area.ts. Then add a CI test that asserts every path in `staticRoutes()` appears in `NAV` or is linked from a page that does.

### 28. The weekly review shows four Edit buttons to six of the eight roles that can open it; the refusal arrives only after they have typed a number and hit Save

🔴 BLOCKER · CONFIRMED · `app/[locale]/(staff)/desk/page.tsx:105`

**Scope** — Correct on all counts (4 editors × 6 ineligible of the 8 desk-area roles). One narrative slip: for officer_ceo/officer_cto/officer_fin, AREAS_BY_ROLE puts `desk` FIRST, so /desk is their landing page, not "the first screen of their second area".

**You see** — A `compliance`, `head_compliance`, `ops_admin`, `officer_ceo`, `officer_cto` or `officer_fin` seat opens /desk, clicks Edit under "emails sent", the button turns into a number field, they type 12, click Save — and get a refusal banner. Four times over, on the first screen of their second area.

**Why wrong** — `saveManualMetricAction` is guarded on `desk.lead.write`, which only `desk` and `desk_lead` hold in PERMS. `AREAS_BY_ROLE` gives the desk area to eight roles. The page renders `<ManualMetricEditor>` unconditionally for all eight. This is the founder's fourth defect class verbatim: walked to the last step of a flow and only there told they were never eligible — except here the flow is two clicks and a keystroke, which makes it worse, not better, because the user assumes they mistyped.

**Fix** — `const mayEdit = session ? can(session, 'desk.lead.write') : false` at the top of desk/page.tsx, and render `{mayEdit && <ManualMetricEditor .../>}`. For the seats that cannot edit, render the manual note (`friday.manualRowNote`) instead of a button, so they still learn where the number came from.

### 29. Four of the eight hubs are pure restatements of their own sidebar — 29 hub links, 29 of them already one click away in the rail

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/admin/page.tsx:67`

**Scope** — 9+11+6+3 = 29 confirmed. Two corrections: (a) in a production build the admin rail is 8 items, not 9 — shell-data.ts:43 filters the devOnly Demo item out, which makes the overlap 8/9 there (see finding 10); (b) the register hub also carries one link the rail does not have, InlineLink → routes.register.commitment(o.nearest.id) at register/page.tsx:105, so its static destinations are 6/7, not 6/6.

**You see** — An `ops_admin` lands on /admin and sees a 3×3 grid of nine tiles — Organisations, Users, Instrument rules, Feature flags, Mock control panel, Clock, Jobs runner, Audit chain, Demo switch — sitting beside a left rail that lists exactly those nine destinations under four group headings. A `compliance` seat gets the same thing at eleven tiles. Every function has two buttons, which is precisely the founder's "even though they might be owned by another menu they have a button on main dashboard".

**Why wrong** — A hub should summarise state and name one next step; these hubs are a second navigation menu wearing a number. The admin hub even says so in its own comment — "The hub used to be a bare grid of links with nothing to read" — the fix was to bolt a count onto each link, not to stop duplicating the rail. Nothing on any of the four hubs is weighted above anything else: admin's nine tiles are nine identical `pnl pnl-int` blocks in a uniform grid; compliance's eleven are eleven identical StatTiles in a 4-column strip. There is no primary action on any of the four.

**Fix** — Delete the link grids. Make each hub a state board: admin shows only the areas whose count is non-zero or anomalous (queued jobs > 0, flags changed today, clock overridden) with one line saying why; compliance shows only the queues with an SLA breach, ranked, and collapses the rest to a single "8 other queues, all clear" line. Keep the rail as the only complete index.

### 30. The market hub's one accent-bordered button is "New listing", which four of the five roles that can open the page are refused for

🟠 MAJOR · CONFIRMED · `app/[locale]/(customer)/market/page.tsx:79`

**Scope** — 2 unguarded entry points on the market hub (header action + empty-state CTA) plus 1 unfiltered sidebar item; 4 of 5 market-area roles (owner, admin, finops, buyer_officer) lack `listing.create`.

**You see** — A `buyer_officer` — whose landing area IS the market — opens /market and the single loudest control on the page, the only one drawn in accent, says NEW LISTING. Clicking it lands on a page whose entire body is a refusal: "Listing is done by the organisation's signing officer." An `owner` gets the same. If the org has no listings yet, the empty state offers the same button a second time.

**Why wrong** — `MarketFrame`'s `aside` is rendered unconditionally at market/page.tsx:78-82 with no `can(gate.session, 'listing.create')` check, even though the destination page performs exactly that check at listings/new/page.tsx:113 and refuses. The sidebar declares `permissions: ['listing.create']` on the same item (lib/nav/market.ts:19) — a declaration nothing reads. So the seat is invited three times and refused once, at the end.

**Fix** — Guard it: `const mayList = can(gate.session, 'listing.create')` and render the aside and the empty-state action only when true. For a `buyer_officer`, the hub's primary action should be "New request" (`routes.market.rfqNew`), which is the verb they actually hold.

### 31. The register hub's two header buttons point at the same URL, and the one styled as primary silently does nothing for five of the eight customer roles

🟠 MAJOR · CONFIRMED · `app/[locale]/(customer)/register/page.tsx:61`

**Scope** — 2 header buttons → 1 destination (`routes.register.reports`). 5 of 8 customer roles (finance, engineer, viewer, signing_officer, buyer_officer) lack `register.report.generate`; 6 of 8 lack `register.source.connect`.

**You see** — A `viewer` on /register sees two buttons side by side: a muted "Latest report" and an accent "Generate a report". Both navigate to /register/reports. There they find a section headed "Generate" containing a reconciliation percentage and then nothing — no form, no refusal, no sentence explaining why. Separately, a brand-new org's `finops` seat sees the one empty-state button "Connect a source", clicks it, and gets a bare grey paragraph: "Connecting sources needs an owner or admin seat."

**Why wrong** — "Generate a report" is a verb promise attached to a navigation link, and it is drawn as the page's primary action while carrying no permission check. On the destination, `canGenerate && !gate.blocked ? <Panel>…</Panel> : null` renders nothing at all when the seat lacks the verb — not a `<Refusal>`, which is the product's own convention everywhere else. Two buttons to one href is the button-sprawl pattern in its purest form: the label differs, the outcome does not.

**Fix** — Collapse to one button whose label matches what will happen: "Open reports" when the seat cannot generate, "Generate a report" only when `page.can('register.report.generate')` is true (and drop the second, duplicate link entirely). Same on the empty state — show "Connect a source" only to seats holding `register.source.connect`, and to everyone else show "Ask an owner to connect a source" with no link.

### 32. The weekly review is the most control-dense hub in the product (28 interactive elements), has zero navigation, and seven of its nine Monthly tiles can never show a number

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/desk/page.tsx:170`

**Scope** — 28 and 7-of-9 both verified. One evidence line is simply false: `grep 'Link|href' desk/page.tsx` returns 7+ hits (methodHref at :53 and the methodHref props at :57, :99, :103, :109, :115, :121), and the page is not link-free — each of its 24 Figures emits an anchor to /method. The accurate statement is "no link to any of the other 14 desk pages", which is true.

**You see** — A `desk` seat opens the first page of their area and gets 24 bracketed figures stacked in four panels, four Edit buttons, and not one link to any of the other 14 desk pages. The bottom panel, "Monthly metrics", is nine tiles of which seven read "—" with the grey word `unmeasurable` beside them and will read that way forever. A newcomer reading this page has no idea where to go next or which numbers are real.

**Why wrong** — The desk hub inverted the other hubs' mistake: instead of duplicating the rail it abandoned navigation entirely, so the founder's own weekly sheet is a dead end. And a third of its surface area is permanently empty — `timeToFillDays`, `buySellRatio`, `quoteDispersion`, `hoursToCloseTrend`, `costToOnboardTrend`, `membersVsVolume`, `twoSidedCoverage` are hard-coded nulls with no upstream table, honestly labelled but still rendered at full weight, indistinguishable at a glance from a metric that is merely zero this week.

**Fix** — Cut the seven unmeasurable tiles down to one line under the panel — "7 monthly metrics await their upstream tables" with the names listed in small text — so "fill rate" and "prints per series" become legible. Then give the hub what it has none of: three or four links to the desk pages the numbers point at (pipeline, consents, deals, reconciliation), placed on the panel that produced the number.

### 33. Every <Figure> emits its own "method ↗" anchor, so a hub renders dozens of identical links that all go to the same place

🟠 MAJOR · CONFIRMED · `components/figure/figure.tsx:146`

**Scope** — Static <Figure call sites: 127 by `grep -rnoE '<Figure($|[^A-Za-z])' app components` (≈124 excluding the two inside components/figure/ and the one in a desk/page.tsx header comment) — not 128. Everything else holds.

**You see** — On the weekly review, twenty-four little "method ↗" links, one under every number, twenty-two of which are byte-identical to the one above. On the compliance hub, eleven identical ones. A keyboard user tabbing across the desk hub hits 24 links before reaching the first thing that does something.

**Why wrong** — This is button sprawl generated by a component rather than by a page, which is why it is everywhere at once. The provenance chip is the right idea — every figure should say where it came from — but a link per figure is the wrong rendering when a panel's figures all share one method anchor. `<FigureCell>` already solves this correctly for tables: it puts the whole chip in a `title` attribute and renders no anchor at all (figure-cell.tsx:37-39).

**Fix** — Render the anchor once per panel, not once per figure: hoist it to `<Panel>`/`<StatStrip>` when every child shares an anchor, and keep the per-figure `method ↗` only when a figure's anchor differs from its container's. Keep the full provenance chip in each Figure's `title`, as FigureCell already does.

**Amended 19 Sep 2026 — the anchor moved instead, and the keyboard count went the wrong
way.** The sprawl is off the page. Since `density="quiet"` became `<Figure>`'s default
(ADR-0005) `method ↗` renders inside `<Provenance>` rather than under the number, so the
Weekly review draws one 24×24 trigger per figure where it drew twenty-four identical visible
links. The fix above — hoist the anchor to the panel — was not taken and is moot for the
ink.

It is not moot for the keyboard, and that is the part worth recording rather than closing.
`.prov-panel` is CLIPPED, not hidden — which is exactly what keeps it in the accessibility
tree — and a clipped link is still in the tab order. A quiet figure therefore costs TWO tab
stops, the trigger and the method link inside its panel, where the 18 Sep `<details>` cost
one (a closed `<details>` does not render its contents, so the link inside it was not
focusable). The sentence above understates today's product rather than overstating it: the
desk hub's twenty-four figures are forty-eight stops before the first thing that does
something. Carried into `docs/adr/0005-provenance-density.md` under its limitations.

### 34. The admin hub renders a Demo switch tile in production that the sidebar deliberately hides, and it leads to a dead-end page

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/admin/page.tsx:80`

**Scope** — 1 of the admin hub's 9 tiles. The sidebar filter (`shell-data.ts:43`) is the only place `devOnly` is read; the hub does not consult it.

**You see** — In a production build an `ops_admin` sees nine tiles on /admin. The ninth, "Mock control panel"… sorry, "Demo switch", shows a grey `off` chip. The left rail has only eight items — Demo is gone from it. Clicking the ninth tile lands on a page whose whole body is "The demo switch is off (needs a non-production build with the mock clock enabled)."

**Why wrong** — The nav registry made the right call — `devOnly: true` — and the hub ignores it, so the two menus disagree about what exists. The tile even renders the correct `off` state chip, meaning the page knows it is disabled and links there anyway. This is the founder's third defect class exactly: a control shown to someone who cannot use it, whose click produces a refusal instead of an outcome.

**Fix** — `...(demoOn ? [{ href: routes.admin.demo, … }] : [])` in the links array — one spread. Better, build the hub's tile list from `NAV.find(n => n.key === 'admin').groups` so the hub and the rail can never disagree again.

### 35. 123 of 185 empty states offer no next action, and 49 of them say only "No rows." or "Nothing here yet." — an empty regulator hub is six of those stacked

🟠 MAJOR · OVERSTATED · `components/app/empty-state.tsx:9`

**Scope** — 185 call sites and 62 with `action=` (→ 123 without) are exact. `admin.shared.empty` ("Nothing here yet.") = 11 sites, exact, of which 5 are on the regulator hub. But `common.table.empty` ("No rows.") is referenced at 34 sites in app/+components/, not 38 — and only ~18 of those are EmptyState sentences; the rest are `emptyText=` props, bare <p>/<li> fallbacks and one dev-page label. So the headline "49 of them" …

**You see** — A `reader` seat signs in, lands on /regulator — their only page, in their only area — and on a fresh venue sees six headings each followed by a box saying "Nothing here yet." or "No rows.", with no explanation and nothing to click. The page has zero interactive controls of any kind. They have no way to tell whether the venue is empty, their access is broken, or the page failed.

**Why wrong** — An empty state is the screen a newcomer is most likely to see first, and it is where "even a kid can find out about all the functions" is won or lost. Two thirds of them here name neither what is missing nor what to do. The component's own header comment documents the problem and says the fix is the copy, not the code — that fix was never made. The regulator hub compounds it: `lib/nav/regulator.ts` gives the area one sidebar item, which points at the page you are already on, so the rail offers no escape either.

**Fix** — Replace the two shared strings with a per-surface sentence naming the thing that is missing, following the model already in register.json ("No source connected and no commitment entered — there is nothing to measure yet."). On /regulator, replace the six boxes with one page-level state: "Nothing has been executed on this venue yet. Six tables will fill here as listings are matched, consented and printed."

### 36. Hub headings and ledes are written in internal shorthand — sections are named by how many items they contain, and one hub's lede is just a comma-list of the tiles below it

🟡 MINOR · OVERSTATED · `messages/en/desk.json:56`

**Scope** — 4 of the desk hub's 5 section titles are named by their item count ("Roadmap five", "Market five", "Provider five", "Weekly four"), not 5 of 5 — messages/en/desk.json:71 "monthly": "Monthly metrics" is an ordinary descriptive title. The two ledes and the leaked Postgres role name are exactly as claimed.

**You see** — A new desk hire opens /desk and reads "Weekly review — Three fives, the weekly four, and the trailing monthly metrics." In Turkish: "Üç beşli, haftalık dörtlü…". Nothing on the page says what any of the five groups is for. An ops_admin opens /admin and reads a lede that lists the nine tiles printed directly underneath it. A regulator opens /regulator and reads "Every figure below is read as app_regulator, which holds SELECT and nothing else."

**Why wrong** — Not one of the eight hubs opens with a sentence telling a newcomer what the area is FOR before showing numbers. Four say what they contain ("Three fives…", "Organisations, users, instrument rules, feature flags…", "This organisation's listings, the slices it is buying, and the five numbers…"), which is a table of contents, not an explanation. "Roadmap five" names a group by its cardinality, so the heading changes meaning if a metric is ever added. And `app_regulator` / `SELECT` are database implementation details in the first sentence a regulator ever reads. Only /register's lede actually explains a purpose.

**Fix** — Rewrite the five desk headings for what they measure ("Getting to the filing", "Deals moving through the market", "Provider consent turnaround", "Last four weeks by provider", "Trailing monthly"). Replace the admin and market ledes with a purpose sentence ("Everything that configures the venue itself: who has an account, what may be listed, and what the system is currently doing."). Replace the regulator lede with "You can read everything here and change nothing."

### 37. The area switcher shows no current area on /settings/billing and /settings/payout, the two settings pages that are reachable

🟡 MINOR · CONFIRMED · `components/register/frame.tsx:108`

**Scope** — 2 pages (/settings/billing, /settings/payout). `areaOf()` returns null for both because `/settings` is absent from the 8-entry `AREAS` array.

**You see** — A customer `owner` clicks Billing in the Register sidebar. The sidebar survives and highlights Billing — but the top bar's area tabs all go dim at once: neither REGISTER nor MARKET is underlined any more, so for two pages the header says you are nowhere.

**Why wrong** — `RegisterFrame` already noticed half of this problem and patched it — it re-fetches the Register sidebar when `shell.nav` comes back empty (frame.tsx:109-114) — but it patches only `shell.nav`, leaving `shell.areas` as computed from the settings path, where every entry has `current: false`. `MarketFrame` solved the same problem correctly for /signatures by normalising the path before it reaches `authedShellData` (market-frame.tsx:96).

**Fix** — Do what MarketFrame does — pass `areaOfRoute(current) ? current : routes.register.root` into `authedShellData` and then re-mark the sidebar's `current` against the real path. That fixes both the tabs and the rail with one call instead of two. It becomes unnecessary once `/settings` is a real area (see the settings-island finding).


---

## Task flows, wizards & reversibility

Getting from the start of a job to the end of it, and getting back out.

*11 findings — 4 blocker, 6 major, 1 minor*

### 38. Onboarding has no forward path and no exit — a new seller is stranded on step 1

🔴 BLOCKER · CONFIRMED · `components/app/stepper.tsx:44`

**Scope** — All 5 onboarding steps (profile, kyb, providers, payout, acknowledgements). A grep for Link/href across app/[locale]/onboarding/** returns exactly 2 hits, both in layout.tsx/page.tsx for the signed-out case — zero forward links in any step body.

**You see** — A brand-new customer signs up, lands on /onboarding/profile, fills the entity form and clicks Save. A green "Saved" banner appears and nothing else changes. The "KYB" entry in the step rail is rendered as a disabled <span>, the sidebar is empty, and there is no Next button anywhere on the page. The only way to reach step 2 is to type /onboarding/kyb into the address bar.

**Why wrong** — Three independent mechanisms that could move the user forward are all absent. (1) Stepper only links a step whose state is 'completed' or 'current'; a not-yet-started step is 'upcoming' and renders as an aria-disabled span — correct for a rail, fatal when nothing else advances. (2) None of the five onboarding actions redirect or return a next target: ActionState has no `next` field and saveProfileAction ends `return ok('saved')`. (3) The onboarding routes belong to no nav area (lib/routes.ts:212 — "or null (auth, onboarding, …)"), so shellData's `NAV.find((n) => n.key === area)` misses and `nav` is []. Step 5 is the same dead end in reverse: after the last acknowledgement is signed there is …

**Fix** — Give each onboarding step a primary "Save and continue" that posts and then navigates to the next step's route: add `next?: string` to components/auth/action-state.ts's ok state (copy MarketActionState, lib/actions/market-seller/state.ts:18,25), return the next step's href from all five actions, and have AuthForm push it the way MarketForm does at listing-wizard.tsx:79-86. Add a sixth terminal step /onboarding/done whose primary action is the seat's landing route, and make the last acknowledgement redirect there once all four required kinds are signed.

### 39. The four-eyes lift on /compliance/ladder can never be approved — the wrong entity's id is passed, and all three stages render at once

🔴 BLOCKER · OVERSTATED · `app/[locale]/(staff)/compliance/ladder/page.tsx:85`

**Scope** — One of three sibling pages is miswired; the lift is still reachable via /compliance/ladder/appeals for a tenant that has filed an appeal. A suspended tenant with no appeal has no working lift.

**You see** — A `head_compliance` officer opens /compliance/ladder on a suspended member. Under the tenant card, "Request lift", "Approve lift" and "Apply lift" all appear at once, all enabled, before anything has been requested. Clicking "Approve lift" always returns REF `not_found`. There is no path in the UI that lifts a sanction step, so a suspended tenant stays suspended forever.

**Why wrong** — `openLift` is a row from `ladderEvents()`, which selects `e.id` from `compliance.sanction_event`. The page hands that same id to RequestLiftForm as `sanctionEventId` (correct), to ApplyLiftForm as `sanctionEventId` (correct) — and to ApproveLiftForm as `fourEyesActionId`, which approveFourEyesHandler looks up in `ops.four_eyes_action`. A sanction_event UUID is never a four_eyes_action UUID, so the select returns nothing and the handler throws. Separately, the three forms are rendered on a single `openLift &&` condition with no state gating, so the officer who just requested the lift is shown the approve button they are forbidden to press (four_eyes_same_person) and the apply button that …

**Fix** — Copy the halts page exactly. Extend lib/queries/compliance/ladder.ts's ladderEvents to left-join ops.four_eyes_action on `subject_ref = 'sanction_event:' || e.id` and return `liftFourEyesActionId`, `liftRequestedByName`, `liftApprovedByName`; then render one stage at a time — request when nothing is pending, approve (with the real four-eyes id, hidden from the requester) when a request exists, apply when approved.

### 40. The 8-step listing wizard refuses at step 8 on an onboarding acknowledgement it never checks at step 1

🔴 BLOCKER · CONFIRMED · `lib/actions/market-seller/wizard.ts:673`

**Scope** — Every seller who reaches /market/listings/new without the `finality` acknowledgement. `finality` is checked in exactly one place in the whole codebase — this line — and nowhere in marketGate, in the wizard page's own gate at listings/new/page.tsx:99-115, or in steps 1-7.

**You see** — A signing officer picks a commitment, creates a slice, files a provenance declaration, polls the attestation, computes the corridor, passes the screen and the consent precheck — eight forms, each writing real rows — then ticks "I confirm" on the schedule and clicks Sign. They get REF `finality_ack_missing`: "Sign the acknowledgement of finality in onboarding before anything is listed." The refusal box has no link to onboarding. The draft is stuck at `intake`.

**Why wrong** — This is the textbook late failure. The eligibility fact — a row in core.acknowledgement — is knowable before the user types anything, and the page already runs a gate (marketGate with requireTier 'T2') and a permission check (can(gate.session, 'listing.create')) at the top. `finality` was simply left out of both. Worse, it is checked inside the sign transaction after storeDocument and before advanceListing, so the failure arrives at the single most expensive moment in the flow. The buyer-side equivalent (lib/queries/market-buyer/eligibility.ts) already computes a `missingStep` up front and exists to be rendered as an E0 — the seller side has no counterpart.

**Fix** — Add a sellerEligibility() query mirroring lib/queries/market-buyer/eligibility.ts that returns the first missing prerequisite (finality ack, trusted payout account, sanction-ladder standing) and call it in marketGate alongside requireTier. When something is missing, render the existing EmptyState with `action={{ label: …, href: routes.onboarding.acknowledgements }}` instead of letting the user into the wizard — the same shape market-frame.tsx:59-63 already uses for the KYB tier gate.

### 41. /market/rfq/new gates nothing — an ineligible buyer runs a whole RFQ cycle and is refused only at Accept

🔴 BLOCKER · CONFIRMED · `app/[locale]/(customer)/market/rfq/new/page.tsx:20`

**Scope** — The whole buy-side journey. eligibilityFor() is called on exactly one of the eight /market buyer pages: browse. /market/rfq, /market/rfq/new and /market/quotes never call it, and neither does createRfq.

**You see** — A `buyer_officer` with no verified payment method opens /market/rfq/new, picks an instrument, enters units, a region, a transfer-by date and a quote window, and submits. The RFQ is created successfully. Sellers are invited and submit sealed quotes. Hours later the window closes, the quotes reveal, the buyer clicks Accept on the best price — and gets REF `buyer_payment_method_missing`. Every seller who quoted did the work for nothing.

**Why wrong** — `marketGate({ current })` is called with no requireTier and no eligibility check, and createRfq's guard checks only the `rfq.create` permission and the instrument's price mode. The first and only eligibility check in the buy-side chain is buyerEligibility() inside the match transaction. The product already knows how to do this honestly one route away: browse/page.tsx computes `elig` and renders the Bid button only when `elig.eligible`, falling back to a plain sentence. /market/rfq/new was never given the same treatment, and it is the route with far more sunk cost behind it.

**Fix** — Call `eligibilityFor` in rfq/new/page.tsx immediately after the gate and, when `missingStep` is non-null, render an EmptyState whose action links to the fix for that step (payment_method → routes.market.paymentMethod, mirror_ack → routes.onboarding.acknowledgements, provider_account → routes.onboarding.providers, kyb_tier → routes.onboarding.kyb) instead of the form. Add the same check to createRfq's handler so a typed URL cannot bypass it.

### 42. <Refusal> cannot carry a next step — every refusal in the product is a dead end

🟠 MAJOR · OVERSTATED · `components/app/refusal.tsx:15`

**Scope** — 31 <Refusal> call sites across 28 files (30 across 27 excluding the dev gallery), plus the four hand-rolled banners.

**You see** — On /market/browse a `buyer_officer` with no verified card sees a red box: "REF · payment_method — Add and verify a payment method…" with a rule line and an audit id. There is nothing to click. The page does not say the fix lives at /market/payment-method, and the sidebar does not highlight it. The user has to go find it.

**Why wrong** — The component's props are `{code, rule, message, auditId, labels}` — it renders a code, a sentence, a rule and an audit id and stops. A refusal is the single moment in the product where the user most needs a route forward, and it is the one surface that structurally cannot offer one. The sibling component solved this: EmptyState takes `action?: {label, href}` and renders it as a primary button. Note the browse call site passes `rule=""`, so that instance shows an empty RULE label as well.

**Fix** — Add `action?: { label: string; href: string }` to <Refusal> and render it below the rule line, matching EmptyState's button. Then add a `refusalDestination(code)` map beside lib/actions/*/refusals.ts that resolves each refusal code to its remedy route, and pass it from the four form banners so every REF in the product arrives with a way out. Keep the code reachable from role="alert" without an intervening </div> — e2e/journeys/smoke.spec.ts:55 depends on that.

### 43. 22 irreversible actions ship with no confirmation step; components/ui/dialog.tsx is imported by nothing but the command palette

🟠 MAJOR · OVERSTATED · `components/compliance/halts-decision.tsx:31`

**Scope** — ~14 destructive server actions, not 29; 5 <Confirm> checkboxes, not 7, none of them in the execution forms; only a minority of the destructive controls are literally one-click — most demand a typed reason first. Zero dialogs is exact.

**You see** — On /compliance/halts an officer picks a scope from a select that offers `all`, types a trigger, and clicks Halt. The entire venue stops — no summary of what `all` covers, no second step. On /compliance/ladder a single click on "Step · delisted" permanently delists a member. On /compliance/kyb/[orgId] "Reject" fails an organisation's KYB. On /desk/deals/[id] "Close lost" sits in the page header's primary-action slot. On /market/rfq/[id] "Decline" kills a quote with no un-decline action anywhere in the codebase. On /provider/consents/[id] "Refuse in writing" terminates the transfer. None of these confirm.

**Why wrong** — The product has a confirmation vocabulary and applies it in exactly one area. components/market/listing-wizard.tsx:194-207 exports a <Confirm> checkbox, and exits-panel.tsx:83 uses it to make a seller acknowledge the buyer's documented costs before withdrawing from `matched` — but withdrawing from `listed` in the same panel has no confirm at all, and neither does anything outside /market. Pipeline is the worst case: RejectForm is an inline free-text input plus a submit button inside a table row, so rejecting a listing is the same physical gesture as editing a cell.

**Fix** — Wire components/ui/dialog.tsx into a shared <ConfirmAction> that wraps a DeskForm/ComplianceForm/ProviderForm submit: it names the subject, states the consequence in one sentence, and requires a distinct confirm click — with a typed subject name for the three that are venue-wide or terminal (halt scope=all, ladder step=delisted, KYB reject). Apply it to the 22; leave the wizard's existing <Confirm> checkboxes alone.

### 44. Desk, compliance, admin and auth forms never rotate the idempotency key, so a corrected resubmit silently replays the first response

🟠 MAJOR · OVERSTATED · `components/desk/desk-form.tsx:29`

**Scope** — 31 of 32 DeskForm sites plus every AdminForm. The 26 compliance decision forms unmount on success via onDone and cannot hit the replay.

**You see** — On /desk/deals/[id] a desk operator records a recovery event of 5,000 USD. Nothing visible happens (DeskForm's Banner renders only refused and error states). Assuming it failed, or wanting to add the second event, they change the amount to 3,000 and submit again. The action returns ok, the page revalidates, and only one 5,000 row exists. The second event was never written and nothing said so.

**Why wrong** — `const [idempotencyKey] = useState(() => crypto.randomUUID())` has no setter, so one mounted form carries one key for its whole life. withIdempotency selects on `key = $key and action = $action and expires_at > ops.now()` and, on a hit, returns `{ replayed: true, value }` without ever invoking the handler — for 24 hours. The four bases that got this right adjust the key during render whenever the action state settles, exactly as their own comments describe: "A settled response is the end of one intent; the next submit is a new intent with a new key." DeskForm's own comment claims the same discipline ("Mints the idempotency key (Invariant 23 …)") while implementing the opposite.

**Fix** — Port register/form.tsx:41-48's derived-during-render key rotation into desk-form.tsx, compliance-form.tsx, admin-form.tsx and auth-form.tsx verbatim — one key per intent, not per mount. While there, make DeskForm's Banner render the ok state too (it currently returns null at desk-form.tsx:79 for anything that is not refused or error), so a successful desk action says so.

### 45. Only the listing wizard has a success destination; everywhere else a completed action ends in a banner on the same page

🟠 MAJOR · OVERSTATED · `components/desk/action-state.ts:1`

**Scope** — 4 success destinations exist (wizard `next`, auth `to`, 2 desk lead redirects), not 1; the banner-only pattern still covers the other ~160 actions.

**You see** — A buyer accepts a quote on /market/rfq/[id]. A match, a slice, a fee assessment and a consent request are created. The row's action cell turns into a 12px green word, "Accepted". The page does not move to /market/matches/[id], where the consent status, the funding state and the settlement live — the buyer is not told that page exists. A desk operator who creates a consent, an index admin who publishes a series, a compliance officer who approves a KYB tier all get the same: a coloured sentence, and they must navigate themselves.

**Why wrong** — The pattern that solves this is already built and proven. MarketActionState carries `next`, thirteen wizard steps return it (wizard.ts:158, 216, 285-287, 322, 362, 479, 580, 625, 657, 720-721), and MarketForm pushes it. That machinery was never given to the other seven areas, so a flow that crosses an area boundary — accept a quote and you are now in Transfers; approve a KYB check and the tenant's tier changed — silently ends where it started. sealed-quotes.tsx is the sharpest case: acceptQuote already returns the new sliceId as `ref` via toBuyerState(matched, 'sliceId') (rfq.ts:183), and the component throws it away.

**Fix** — Add `next?: string` to the seven remaining action-state shapes and the router.push branch to their form bases (DeskForm, ComplianceForm, AdminForm, AuthForm, RegisterForm already refreshes, ProviderForm already refreshes). Then set it on the actions that finish a journey leg: acceptQuote → routes.market.match(sliceId), sendConsent → routes.desk.consent(id), decideKyb(approve) → routes.compliance.kyb(tenantId), saveCommitment → routes.register.commitment(id).

### 46. Decision surfaces render every possible verb as a co-equal standalone form — no primary, no sequencing

🟠 MAJOR · OVERSTATED · `app/[locale]/(staff)/compliance/kyb/[orgId]/page.tsx:110`

**Scope** — 55 sibling decision forms is accurate; the /desk/pipeline row shows at most 2 co-equal controls, not 3.

**You see** — On /compliance/kyb/[orgId] the reviewer reaches "Decide" and gets a three-column grid: Approve (a tier select, a checkbox, a country field, a button), Defer (a textarea, a button), Reject (a textarea, a button) — all visible, all identical in weight, nothing indicating which is the expected outcome or that Reject is terminal. On /desk/pipeline every listing row carries up to three buttons side by side (Attest, Precheck, Reject) with a free-text reason input wedged between them, so approving and destroying a listing are the same gesture at different x-coordinates.

**Why wrong** — This is the founder's "every single thing is a separate button" complaint landing on the screens where it costs the most. Each verb was implemented as its own <form> because each posts its own Server Action, and the page then lays the forms out as a flat grid. Nothing expresses that Approve/Defer/Reject are three answers to one question, that Reject is irreversible while Defer is not, or — on the ladder and halts pages — that request/approve/apply are a sequence rather than a menu. A single decision becomes a visual multiple-choice with no hierarchy.

**Fix** — Collapse each decision into one form with an explicit outcome control: a radio group or segmented choice for the verb, fields that reveal only for the chosen verb, and one primary submit. decideKybAction already takes `decision` as a hidden field (kyb-decision.tsx:23,47,62), so the server side needs no change — only the three components merge into one <DecideKyb>. On table rows, keep the one advancing verb inline and move destructive verbs behind a row menu (components/ui/dropdown-menu.tsx is already in the repo and unused by these pages).

### 47. 122 of 184 empty states say what is missing but not what to do about it

🟠 MAJOR · CONFIRMED · `components/app/empty-state.tsx:9`

**Scope** — 184 <EmptyState> call sites; 62 pass `action`, 122 do not. The staff areas fall back to two shared strings — `c('table.empty')` and the compliance/desk 'Nothing here yet' — neither of which names a subject or a next step.

**You see** — A desk operator opens a deal that no longer resolves and sees a grey box reading "No rows." with nothing to click — no link back to /desk/deals, no explanation. A compliance officer following a stale link to /compliance/kyb/[orgId] gets "kyb.notFound" and a blank page. A buyer on /market/browse with no live listings sees one sentence and no suggestion to open an RFQ instead, even though /market/rfq/new is the obvious next move.

**Why wrong** — An empty state is a branch point, not a status line: the user arrived expecting content and the product's job is to say where the content comes from. The component supports exactly this — `action?: { label, href }` renders as a primary button — and its own file comment already documents the gap ("123 of the 185 call sites pass no `action` at all… neither of which names what is missing or what to do"). It was written down and not acted on. Note the well-done counter-examples in the same codebase: desk/executions/[sliceId]/page.tsx:83-84 gives both its empty states an action, and market-frame.tsx:53,59-63 routes its gates to the onboarding step that fixes them.

**Fix** — Sweep the 122 actionless sites and give each one the route that produces the missing thing — a list page for a not-found detail, the creating wizard for an empty board, the prerequisite step for a gated surface — and replace the two shared fallback strings with per-surface sentences that name the subject. Treat a bare `c('table.empty')` inside an EmptyState as a lint failure.

### 48. 115 of 131 pages have no breadcrumb, so a detail page reached from a list has no way back

🟡 MINOR · OVERSTATED · `app/[locale]/(staff)/compliance/kyb/[orgId]/page.tsx:69`

**Scope** — 16 of 131 pages pass crumbs (6 desk + 9 customer + the dev gallery). The gap is compliance/admin/index/provider, which have zero — not 'every area except desk'.

**You see** — A compliance officer clicks a row on /compliance/kyb, lands on /compliance/kyb/[orgId], approves the tier, and has no control that returns them to the queue. The sidebar's KYB entry points at the list, but it is not marked current for the detail route, so the only reliable way back is the browser button. The same is true of every provider consent, every index series, every admin org.

**Why wrong** — PageHeader has supported breadcrumbs since it was written (`crumbs?: Crumb[]`, rendered as a nav with aria-label="Breadcrumb" and aria-current on the leaf) and one area adopted it. Every nested route that is entered from a list and exited by an action needs the trail, because the sidebar only tracks the list route. This is the "where am I and how do I get back" half of the founder's complaint, and the fix is a one-line prop on each frame call.

**Fix** — Add a `crumbs` helper per area frame the way components/desk/desk-frame.tsx exports deskCrumbs, and pass it from every page whose route has more than one segment below the area root — starting with the seven dynamic-segment detail pages listed above. Make the area frame require crumbs for dynamic routes so a new detail page cannot ship without one.


---

## Onboarding, first run & discoverability

What happens to someone who has never seen this product.

*10 findings — 2 blocker, 5 major, 3 minor*

### 49. Onboarding cannot be advanced by clicking — the button says "Save and continue" and nothing continues, and the next step is rendered as a disabled span

🔴 BLOCKER · CONFIRMED · `components/app/stepper.tsx:45`

**Scope** — 5 step pages + onboarding-frame.tsx + onboarding-forms.tsx: 0 next-step controls, verified. Minor: "no other control on the page" ignores the surrounding Shell chrome (area switcher, ⌘K), none of which advances onboarding.

**You see** — A newly approved `owner` opens /onboarding/profile, fills in twelve fields, presses the button labelled "Save and continue", sees a green "Saved." box — and stays on step 1 forever. "Know-your-business" in the left rail is grey and not clickable. There is no other control on the page. The only way to reach step 2 is to type /onboarding/kyb into the address bar.

**Why wrong** — Stepper marks any step that is neither current nor already-completed as `upcoming`, and `navigable = state !== 'upcoming'` makes it a non-interactive span. Saving step 1 marks step 1 completed; it does not make step 2 completed, so step 2 stays `upcoming` and stays disabled. The five server actions all end in `ok('saved')` and never redirect. The submit label `onboarding.shell.save` promises navigation the product does not implement — in both locales ("Save and continue" / "Kaydet ve devam et"). CI cannot catch it: e2e/journeys/auth.spec.ts:190,208,215 reaches every step with `page.goto()`, never with a click.

**Fix** — Each onboarding server action returns a redirect to the next incomplete step (STEP_ORDER in components/auth/onboarding-steps.ts already encodes the order), and each step page renders one explicit primary control — "Continue to know-your-business →" — under the form. Additionally, make the immediate next step navigable in Stepper (`navigable = state !== 'upcoming' || i === firstIncompleteIndex`) so the rail is a real map rather than a progress bar.

### 50. /onboarding has no entry point anywhere in the signed-in product — a user who leaves it mid-way can never get back, and is never told it is unfinished

🔴 BLOCKER · CONFIRMED · `components/app/shell-data.ts:53`

**Scope** — The 8 nav files hold 81 sidebar items, not 113 (register 16, market 11, desk 15, compliance 14, index 11, provider 4, admin 9, regulator 1; one of them devOnly). 0 of the 81 point at /onboarding — the claim itself holds.

**You see** — An `owner` completes the entity profile, closes the tab, and signs in the next day. `landingForRole('owner')` sends them to /register. The Register renders normally — sidebar, figures, empty states — with no banner, no badge, no sidebar entry and no ⌘K result saying four onboarding steps are still open. There is no path back to /onboarding from any screen they can reach, so their organisation stays at KYB T0 and they never learn why the Market refuses them.

**Why wrong** — The ⌘K palette is built from `NAV` plus home, method and the areas; /onboarding is not an area and is in no NAV group, so it is in neither the sidebar nor the palette. The three links that do exist are gated on states this user is not in: register/frame.tsx:120 fires only when `!page.tenant` ("This account holds no seat in an organisation yet") and market-frame.tsx:53 is documented in its own comment as "Unreachable through the matrix". During onboarding itself the sidebar is empty — `areaOf('/onboarding/profile')` returns null, so shell-data.ts:39-45 yields `nav: []` — while the topbar still shows every permitted area, so one click on "Register" walks the user out of onboarding with no …

**Fix** — Give onboarding a permanent home: a "Finish setting up" item pinned at the top of the Register sidebar and in the ⌘K palette whenever `onboardingState()` reports any step false, plus a persistent bar in <Shell> naming the next incomplete step. Change lib/auth/landing.ts so a customer seat whose onboarding is incomplete lands on the first incomplete step, not on /register.

### 51. /method is the only page that defines what a listing, a slice or a commitment is, and nothing in the signed-in product links to it

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:12`

**Scope** — 81 sidebar items across the 8 areas, not 113 — 0 of them link to /method. The Figure `method ↗` row is 12px (figure.tsx:117 `text-[12px]`), not 9px. states.json: 42 state glosses + 5 page.* strings = 47 leaves.

**You see** — A `signing_officer` on /market reads "This organisation's listings, the slices it is buying, and the five numbers that measure how far each has come" and has no way to find out what the difference between a listing and a slice is. The one sentence in the product that answers it — "A listing is the offer; from the match onward the slice carries the lifecycle, and no exit exists after execution" — sits on /method, which appears in no sidebar and no page header. Its only signed-in doors are the ⌘K palette entry and the 9px "method ↗" link inside an individual <Figure>.

**Why wrong** — The product has a genuine glossary/prospectus page and treats it as a footnote. Every area's nav registry lists only its own operational routes; shell-data.ts injects /method into the command palette only, so discovering the vocabulary requires already knowing to press ⌘K and search for a word you do not have. The state chips that carry the vocabulary through the UI gloss each code with itself, so hovering teaches nothing.

**Fix** — Add a persistent "How this works" item to the shell chrome (beside ⌘K) pointing at /method, and a "Method" item at the foot of every area's nav group list. Promote the vocabulary out of method.json's anchors into a first section of /method titled with the four nouns, and make every StateChip's gloss a real definition rather than the code restated.

### 52. Each seat's landing page leads with a primary button that seat cannot use — and the refusal only arrives after the click

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/market/page.tsx:78`

**Scope** — 3 ungated primary actions confirmed. register.source.connect = owner + admin only (finops lacks it), so the seats refused at /register's empty-state button are finops, finance, engineer and viewer. Only buyer_officer LANDS on /market; owner/admin/finops/signing_officer reach it via the area switcher.

**You see** — A `buyer_officer` signs in, is dropped on /market by the landing resolver, and the single accent-bordered button on the page says "New listing". They click it and get a red REF panel: "permission_denied". An `owner` at a brand-new (T0) org clicks the same button and is told "Listing requires KYB tier T2; this organisation is at T0." A `viewer` at a brand-new org lands on /register, whose empty state is the only thing on the screen, clicks its one button "Connect a source", and is told "Connecting sources needs an owner or admin seat."

**Why wrong** — The wizard checks both the tier and the permission — but at the destination, after navigation, as page content. The hub that links to it checks neither: market/page.tsx passes the link as an unconditional `aside`, and register/page.tsx passes an unconditional `action` to EmptyState. The product already knows the correct pattern: /register/sources computes `canConnect` once and gates both the toolbar and the empty-state action with it, so the button simply is not there for a viewer. The landing pages ignore the pattern they sit next to.

**Fix** — Apply the /register/sources pattern to every hub: compute the verb once (`page.can('listing.create')`, `page.can('register.source.connect')`, `page.can('register.commitment.write')`) and render the action only when it is held. Where the block is a tier rather than a permission, replace the button with the thing that actually unlocks it — a T0 org's Market hub should lead with "Reach KYB tier T2 to list" pointing at /onboarding/kyb, not with "New listing".

### 53. The single handoff out of the waitlist and out of an invitation is a link labelled "Sign in" that actually starts onboarding

🟠 MAJOR · CONFIRMED · `app/[locale]/(auth)/waitlist/page.tsx:148`

**Scope** — 2 sites, both verified; they are the only routes.onboarding.* links outside the onboarding route group other than the 3 conditional empty states.

**You see** — An applicant whose waitlist entry has just been approved sees a green "Approved." chip and, underneath, one link that says "Sign in". They are already signed in — the page is showing them their own session email two lines below. Clicking it does not sign them in; it drops them onto /onboarding/profile, step 1 of a five-step entity questionnaire they were never told was coming.

**Why wrong** — The label is borrowed from a different message namespace: `t('login.submit')` is the submit-button copy for the sign-in form. It says what the control is not, hides what it is, and sets no expectation about the five steps behind it — so the one moment the product has to orient a brand-new organisation is spent on a wrong word.

**Fix** — Replace both with a dedicated key — e.g. auth.waitlist.startOnboarding = "Set up your organisation — 5 steps, about 20 minutes" — rendered as the page's primary button, with one sentence naming the five steps before the click.

### 54. The waitlist instructs the applicant to verify their domain, ships no verify control, and renders a status chip that is hard-coded to "Not verified yet"

🟠 MAJOR · OVERSTATED · `app/[locale]/(auth)/waitlist/page.tsx:117`

**Scope** — 3 auth.waitlist.* keys with 0 render sites: confirmed. But verifyDomainAction exists (lib/actions/auth/waitlist.ts:40) and is rendered staff-side (components/compliance/waitlist-decision.tsx:99) behind compliance.waitlist.approve — the defect is the missing applicant-side control/status, not a missing action.

**You see** — An applicant is told: "Publish the record below as a TXT record on the organisation's domain, then verify. Control of the corporate domain is what the first tier is built on." They publish the TXT record, return to the page, and find no verify button — only a grey chip reading "Not verified yet", which will read "Not verified yet" forever because it is a literal. The step the copy calls the foundation of tier T0 has no control and no feedback.

**Why wrong** — The chip takes no data: `gloss={t('waitlist.domainPending')}` with no conditional on any verification row, so it is a decoration shaped like a status. Combined with the prose imperative "then verify", the screen instructs an action it does not offer — the purest form of the founder's complaint, at the very first screen a prospective customer reaches.

**Fix** — Either build the control — a `verifyDomainAction` server action behind a "Verify domain" button that reads the TXT record and drives the chip through domainVerified/domainFailed — or, if verification is desk-side in this build, rewrite domainBody to say so ("Publish the record below; the desk checks it as part of the review") and delete the three dead keys. Do not leave an imperative with no control.

### 55. Every onboarding button reads "Saved." while it is still saving, and a failed submission also reads "Saved." — inside a red error box

🟠 MAJOR · CONFIRMED · `components/auth/form-parts.tsx:58`

**Scope** — 14 problem call sites (7 submitting + 7 fallback) confirmed; 17 shell.saved references total. The fallback also leaks into the refused/REF branch (form-parts.tsx:49), not just the error branch.

**You see** — A first-time user submits their KYB tier. The button immediately reads "Saved." while the request is still in flight — so they believe it worked and navigate away. If the action then fails with an unmapped code, StateBanner renders a box with a red border and red text whose entire content is the word "Saved."

**Why wrong** — `SubmitButton` shows `pendingLabel` during flight, so passing the success string as pendingLabel asserts the outcome before it exists. `StateBanner` uses `messages.fallback` for BOTH an unknown-code failure (line 57-58, tone = critical) and an unmapped refusal (line 49), so wiring fallback to the success string makes every unhandled error announce success. On the five screens that carry a new organisation's entire setup, the product cannot tell the user whether their data was stored.

**Fix** — Add `onboarding.shell.submitting` = "Saving…" / "Kaydediliyor…" and `onboarding.shell.failed` = "That could not be saved. Quote the reference below." (auth.shared.genericError is already worded for this), then repoint all 14 sites: submitting → shell.submitting, fallback → shell.failed.

### 56. The product's front door is a login form: there is no public explainer, and the only "What this is" copy in the entire signed-out product is hidden below 1024px

🟡 MINOR · OVERSTATED · `components/auth/auth-card.tsx:67`

**Scope** — 7 signed-out (auth) pages + 1 conditional branch render the panel inside `hidden … lg:flex`. A public explainer DOES exist at /method (and /series/[id]); what is missing is any link to it below 1024px and any front-door route to it.

**You see** — Someone who has never heard of Exchange of AI opens the URL on a phone and is shown a sign-in form, a "Request access" link and one line of legal disclaimer. The three sentences that explain what the venue is — "A venue, never a counterparty…", "Credits, keys and funds never pass through it…", "Every figure carries where it came from…" — and the only link to /method are not rendered at all at that width.

**Why wrong** — `landingFor(null)` returns `routes.auth.login`, so `/` is a redirect to a credentials form for everyone who is not already signed in; the product never introduces itself. The one place it does introduce itself is a decorative right-hand aside that Tailwind's `hidden … lg:flex` removes from the DOM under 1024px — so on a phone and on most tablets the orientation content does not merely reflow, it does not exist.

**Fix** — Move the three `shared.panelPoint*` sentences and the /method link into the AuthCard's main column as a collapsed "What is Exchange of AI?" block that renders at every width, keeping the aside as the wide-screen presentation of the same nodes. Give `/` a real signed-out page — the three points, the lifecycle sentence, one screenshot, "Sign in" and "Request access" — instead of a redirect.

### 57. 125 of 185 empty states offer no next action, and the staff areas' empty screens are the single word "None"

🟡 MINOR · OVERSTATED · `components/app/empty-state.tsx:9`

**Scope** — 123 of 185 sites (66.5%) pass no action, 62 do. The word "None" appears in no message file. All 11 shared.empty sites resolve to admin.shared.empty = "Nothing here yet."; all 18 "No rows." sites are desk (16) and provider (2), none in Register.

**You see** — A `desk` seat signing in for the first time at a venue with no deals sees page after page whose entire content is a bordered box containing the word "None". Nothing on the screen says what a deal is, how one gets created, who creates it, or what to do next. A new customer org sees "No rows." on nine of its sixteen Register pages.

**Why wrong** — The empty branch is the ONLY branch a first-run organisation ever reaches, so for a new user these strings are the product. "None" and "No rows." name neither what is missing nor what to do about it — they are table-cell filler promoted to page content. The component's own header comment already documents the defect and it has not been acted on; the two good sentences it cites as the model ("No source connected and no commitment entered — there is nothing to measure yet.") prove the fix is a copy pass, not an engineering one.

**Fix** — Ban `common.table.empty` and `<area>.shared.empty` as EmptyState sentences (keep them for in-table bodies only) and give every one of the 125 action-less sites a per-surface sentence in the register/market model: what is missing, why the screen is blank, and either one action the current seat can actually perform or one sentence naming who can. Add a lint rule asserting `<EmptyState>`'s sentence is not one of the shared generic keys.

### 58. /onboarding always dumps the user on step 1 regardless of progress, and finishing all five steps produces no completion screen

🟡 MINOR · CONFIRMED · `app/[locale]/onboarding/page.tsx:6`

**Scope** — 1 unconditional redirect + 2 dead keys in both locales: confirmed. The two "Continue onboarding" links are `!tenant`-only, so the "clicks Continue onboarding after finishing three steps" path is not actually reachable — the defect is reached by URL.

**You see** — A user who has finished profile, KYB and providers clicks "Continue onboarding" and is put back on step 1, the entity profile, with their own saved data in the fields and no indication of which steps remain. A user who finishes all five sees nothing happen — no confirmation, no "you're set up", no door into the Register; the acknowledgements page just sits there with five signed panels. And although the copy promises "Skip for now", no skip control exists on any step.

**Why wrong** — `OnboardingIndex` is an unconditional `redirect(routes.onboarding.profile)` — it never reads `onboardingState()`, which is already computed on every step page and already knows the first incomplete step (components/auth/onboarding-steps.ts `completedSteps`). The two dead keys show a resume-and-finish design was written and never wired, leaving the flow with no beginning that respects progress and no end at all.

**Fix** — Make /onboarding resolve `onboardingState()` and redirect to the first step whose flag is false, or to a completion screen when all five are true. Build that screen from the existing shell.done copy: what was set up, what tier the organisation now holds, and one primary button into /register. Either wire shell.skip as a real per-step skip or delete it in both locales.


---

## Forms, state coverage & system status

Whether the product tells you what it just did.

*11 findings — 2 blocker, 7 major, 2 minor*

### 59. Six buyer-side forms mint their idempotency key from `useId()`, which is identical for every user, so the first submit replays another tenant's stored response

🔴 BLOCKER · CONFIRMED · `app/[locale]/(customer)/market/nda/nda-form.tsx:13`

**Scope** — 6 form components across the whole buyer side: NDA accept, bid/lift on every /market/browse row, RFQ create, quote accept, quote decline, payment-method add/verify/remove. The NDA form never re-keys at all; the other five re-key only after the first submit.

**You see** — A `finops` buyer at tenant B opens /market/nda and clicks Accept. The button flickers and the form disappears as if it worked. No NDA row was written for tenant B — the server replayed tenant A's `ok` from up to 24 hours earlier. B then hits `nda_not_accepted` refusals on /market/browse with no way to understand why.

**Why wrong** — `ops.idempotency_key.key` is the table's PRIMARY KEY (db/migrations/0011_ops.sql:157) and `withIdempotency` looks up on `where key = $key and action = $action` with no tenant or user in the predicate (lib/queries/auth/idempotency.ts:29-30). `useId()` is deterministic from the component's position in the React tree, so every user who loads the same page gets the same string. Invariant 23's own comment says the key exists 'to survive a lost response' — a key that is shared across tenants inverts it into cross-tenant response theft. Every other form family correctly uses `crypto.randomUUID()`.

**Fix** — Replace `useId()` with `crypto.randomUUID()` in all six sites (match `components/desk/desk-form.tsx:29`). Independently, add `tenant_id` and `actor_user_id` to the `ops.idempotency_key` lookup predicate and to its uniqueness constraint so a key can never be honoured across tenants even if a client mints a weak one.

### 60. React 19 resets every form on submit and no form echoes the submitted values back, so any refusal silently wipes the user's answers — including a 12-answer legally-operative provenance declaration and a 55-control commitment record with a file upload

🔴 BLOCKER · OVERSTATED · `components/market/declaration-form.tsx:63`

**Scope** — ~153 form instances, not ~166. The declaration is 7 radios / 11 controls, not 9 radios / 12 answers. Mechanism (React 19.3.0 unconditional form.reset, zero state echo-back) is fully confirmed.

**You see** — A `signing_officer` on /market/listings/new step 3 answers the nine provenance questions — ticking 'yes' on `promotionalAny` and 'no' on `noDispute` — enters the acquisition date and counterparty, and forgets the confirm checkbox. The server returns `invalid`. All nine radios snap back to the hardcoded defaults (`no, no, no, no, yes, yes, yes`), the date and counterparty are blank, and the banner says 'Some fields need attention.' If the officer just re-ticks the checkbox and submits, they have now signed a declaration that says the opposite of what they answered.

**Why wrong** — The defaults are not neutral — they are the *clean* answers. `promotionalAny/grantedAny/thirdPartyAcquired/fromCreditBroker` default to `no` and `noDispute/agreementPermitsDelivery/notEncumbered` default to `yes`, i.e. the combination that routes straight past manual review in `declareProvenanceAction`. A reset that lands on the pass-through answers for a record the file header calls 'signed by the KYB'd officer, retained eight years, legally operative' is the worst possible failure direction. `components/register/commitment-form.tsx:216` makes it concrete for uploads too: `<input id="cm-doc" name="orderForm" type="file" />` — the reset clears the file selection, so the Order Form PDF must …

**Fix** — Have every guard return the sanitised input alongside a non-`ok` state (`{status:'invalid'|'refused', values}`), and make each wrapper thread `values` into `defaultValue`/`defaultChecked` — `components/index/action-form.tsx`'s `FormFieldSpec` already has the `defaultValue`/`hint`/`error` slots to carry it. For the declaration specifically, drop the hardcoded `defaultValue` from all nine `<YesNo>` calls so an unanswered question stays unanswered rather than answering itself.

### 61. Every Transfers refusal is cached against the idempotency key for 24 hours, and the retry forms never re-mint the key — so "Retry funding" replays the old refusal forever

🟠 MAJOR · OVERSTATED · `lib/actions/transfers/run.ts:74`

**Scope** — 4 `<TransferActionForm>` instances (the Transfers path) plus ~13 `return refused(...)` sites in desk/market-seller handlers, of which the market-seller ones re-key anyway. The ~49 DeskForm/AdminForm/ProviderForm instances do not replay refusals — their refusals are thrown past the idempotency wrapper. The replayed refusal carries no audit id, not the same one.

**You see** — A buyer on /market/matches/[id] clicks "Retry funding", gets REF `funding_failed`, tops up the account, and clicks Retry again. The button goes pending and returns the identical refusal with the identical audit id. It will do so on every click until the tab is reloaded, because nothing was re-run — the stored refusal was replayed.

**Why wrong** — `operation()` catches the refusal and *returns* it (`const r = refusalOf<T>(e); if (r) return r`), and `work` is the function handed to `withIdempotency` at line 91. `withIdempotency` stores whatever `fn()` returns — including `{status:'refused'}` — for 24h. A refusal is a *state of the world*, not an outcome of an intent; caching it means the corrected retry is never executed. `components/transfers/action-form.tsx:28` is `const [key] = useState(() => newIdempotencyKey())` with no setter at all, so the same key is posted on every click of that mount. `components/market/listing-wizard.tsx:74-77` and `components/register/form.tsx:45-48` already got this right (re-key on any non-idle state); …

**Fix** — Only cache `ok` responses: in `withIdempotency`, skip the INSERT when `value.status !== 'ok'`. Then make every wrapper re-mint its key whenever `state.status` leaves `idle`, exactly as `listing-wizard.tsx:74-77` does — `desk-form.tsx:29`, `admin-form.tsx:34`, `compliance-form.tsx:43`, `transfers/action-form.tsx:28`, and `provider-form.tsx:40` (which today bumps only on `ok`).

### 62. A desk form rejected by the zod boundary renders absolutely nothing — `DeskForm`'s banner has no `invalid` branch and no desk call site reads `state.fields`

🟠 MAJOR · CONFIRMED · `components/desk/desk-form.tsx:50`

**Scope** — 31 `<DeskForm>` across 9 files (the named 8 cover 30) plus 9 `<AdminForm>` across 6 pages.

**You see** — A broker on /desk/reference/fx types `1,05` into the unlabelled `rate` box and clicks "Add row". The button greys for a moment, comes back, the row is not in the table, and nothing at all is printed on screen. There is no way to learn that the decimal separator was the problem. Same on /admin/clock: typing `five days` into the amount box does nothing visible, because `AdvanceInput`'s regex rejects it.

**Why wrong** — `lib/actions/desk/guard.ts:73` and `lib/actions/admin/guard.ts:71` both `return invalid(fieldErrors(parsed.error))`, so `invalid` is a reachable state carrying a per-field message. But `DeskForm`'s `Banner` only handles `refused` and `error` and returns `null` otherwise, and `AdminForm` is worse: its `children` prop is typed `ReactNode`, not `(state) => ReactNode` (admin-form.tsx:28), so an admin page structurally *cannot* render a field error even if it wanted to. `components/compliance/compliance-form.tsx:102-114` already documents this exact bug being fixed for compliance — 'the button looked like it had done nothing' — and the fix was never carried across to desk or admin.

**Fix** — Add the `invalid` branch to both banners (copy compliance-form.tsx:108-114), change `AdminForm`'s `children` to the render-prop signature the other five wrappers use, and render `fieldError(state, name)` under each control in components/desk/admin-forms.tsx, deal-detail-forms.tsx, execution-forms.tsx, consent-forms.tsx and pipeline-forms.tsx.

### 63. A successful desk or admin action prints nothing — 39 of 166 forms have no success state, and the whole product contains only 8 `role="status"` announcements

🟠 MAJOR · CONFIRMED · `components/admin/admin-form.tsx:46`

**Scope** — 39 of ~153 forms (not 166); the 39 breakdown (30 DeskForm + 9 AdminForm) is exact.

**You see** — An `admin` on /admin/users clicks "Suspend" on a member. The button greys, comes back, and the only signal that anything happened is that the row's status chip flipped — if they were looking at it. On /market/nda, a buyer clicks "Accept" and the entire form vanishes with no sentence confirming the NDA was accepted or when. A screen-reader user gets nothing in all three cases.

**Why wrong** — `components/index/action-form.tsx:90-94` is the house reference and renders `<div role="status" data-index-ok={…}>{labels.done}</div>`; `components/transfers/action-form.tsx:34` and `components/auth/form-parts.tsx:60` do the same. `AdminForm`'s banner stops at `error` and never handles `ok`, and `DeskForm` makes the success state opt-in via a prop 30 of 31 callers forget. Nielsen #1 is not satisfied by a table that quietly re-renders; a confirmation is what tells the operator the audit row exists.

**Fix** — Add a non-optional `ok` branch to `AdminForm`'s and `DeskForm`'s `Banner` that renders `role="status"` with `labels.done` and the returned `ref`, mirroring index/action-form.tsx:90-94, so success is announced by default instead of per call site. Give `NdaForm`, `AddPaymentMethodForm` and `RemoveButton` the same.

### 64. Nothing in the product is validated in the browser: `noValidate` on 8 of 9 wrappers disables 122 `required` attributes and both `pattern` attributes, so every error costs a server round-trip

🟠 MAJOR · OVERSTATED · `components/market/listing-wizard.tsx:89`

**Scope** — 8 wrappers covering ~139 of ~153 form instances; ~131 `required` attributes suppressed; 1 of 2 `pattern` attributes suppressed (payment-method's `\d{4}` still fires). The 10 buyer-side forms outside the wrappers do run native validation.

**You see** — An officer filling the 20-field KYB form on /onboarding/kyb leaves a required field blank, clicks Submit, waits for the round trip, and gets an error — at which point React has already reset the form (see the reset finding). On /admin/clock, `<input name="amount" pattern="\d+(d|h|m)?" />` looks like it constrains input; because the parent form is `noValidate` the pattern never fires and the value is rejected server-side, where `AdminForm` prints nothing at all.

**Why wrong** — `noValidate` is deliberate (it lets the server own the message and keeps the copy translatable), but nothing was put in its place. The result is that 122 compulsory fields are indistinguishable from optional ones until submit, every one of them costs a network round trip to discover, and two `pattern` attributes are dead code that reads as a guardrail. The `required` prop also never produces a visible marker outside `components/auth/field.tsx:42-46` — `components/register/form.tsx:109 Labelled` takes no `required` prop at all, so the 4 required fields on the commitment form are unmarked.

**Fix** — Either drop `noValidate` and supply `title`/localised `validationMessage` text, or keep it and add a shared client-side pre-submit check that marks empty `required` controls with `aria-invalid` and a message before the request leaves. Either way, add the required marker to `register/form.tsx`'s `Labelled` and to the desk/admin/compliance field markup, matching `components/auth/field.tsx:42-46`.

### 65. The `confirm` checkbox is mandatory in four server schemas but carries no `required` and no error text — an unticked box refuses the submit with a monospace list of raw field names

🟠 MAJOR · CONFIRMED · `components/market/listing-wizard.tsx:194`

**Scope** — 4 blocking `confirm: z.literal('on')` schemas out of 5 in the repo; the reset loses 7 radios plus 2 text fields, not nine answers.

**You see** — A `signing_officer` completes the 9-question declaration on /market/listings/new, misses the confirm tick, and submits. The banner reads "Some fields need attention." followed by a bulleted `confirm` in monospace. The checkbox itself is 60px further down, unchanged and unmarked. The nine answers above have been reset.

**Why wrong** — `MarketBanner`'s `invalid` branch maps `Object.keys(state.fields)` to `<li><code>{f}</code></li>` — it prints the machine field name and discards `state.fields[f]`, which holds the actual zod message. A form whose only failure mode is a missed checkbox therefore reports that failure as the untranslated token `confirm`, with no visual connection to the control. `FieldBlock` (listing-wizard.tsx:159) already accepts an `error` prop and renders it inline; `<Confirm>` was written without one.

**Fix** — Give `<Confirm>` an `error` prop wired to `state.fields.confirm`, render it beside the checkbox in `--critical` with `aria-invalid`, and add `required`. In `MarketBanner`'s invalid branch print `state.fields[f]` (the message) rather than `f` (the key), or drop the list entirely once each field renders its own error.

### 66. 120 of 182 empty states leave the user with a sentence and no way forward, and 11 compliance pages say "Sign in to see the queues." without a sign-in link

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/compliance/holds/page.tsx:48`

**Scope** — 185 call sites, 62 with an action, 123 without — the by-area breakdown and the 11 compliance sign-in panels are exact.

**You see** — A signed-out visitor opening /compliance/holds gets a bordered panel reading "Sign in to see the queues." and nothing else — no button, no link. Every other area handles the same case correctly: /desk, /admin, /index, /register and /market all render `<EmptyState sentence={guard.signInRequired} action={{label: signIn, href: routes.auth.login}}`. A `desk` operator opening /desk/deals with no deals sees a panel reading "No rows."

**Why wrong** — The component's own header comment already names this: 'The remaining job is the copy, not the component. 123 of the 185 call sites pass no `action` at all, and the staff areas fall back to two shared strings — "No rows." and "Nothing here yet." — neither of which names what is missing or what to do.' The count has moved by three; the defect has not. The compliance sign-in case is the sharpest instance because the sentence is an *imperative* the page refuses to make actionable.

**Fix** — Add `action={{ label: t('guard.signIn'), href: routes.auth.login }}` to all 11 `overview.noSession` sites in app/[locale]/(staff)/compliance/**. Then replace the 29 `c('table.empty')` / `t('shared.empty')` uses with a sentence naming the thing that is missing plus the action that would create it — the register and market sites (e.g. register/page.tsx:46, market/page.tsx:106) are the working model.

### 67. 119 named form controls have no label, id or aria-label; 52 rely on a placeholder alone, and 33 of those placeholders are hardcoded English strings in an EN+TR product

🟠 MAJOR · OVERSTATED · `components/desk/admin-forms.tsx:21`

**Scope** — 76 unlabelled named controls (82 incl. component wrappers), 58 placeholder-only, 18 with no accessible name at all (24 incl. wrappers). 45 in admin-forms.tsx and the 33 hardcoded-English placeholders are exact. On /desk/reference/price-points it is 1 control with no name, not 4.

**You see** — A Turkish-locale `broker` on /desk/reference/price-points sees a row of eight bare boxes reading `provider`, `model`, `class`, `region`, `unit`, `rate`, a 3-character box with no caption at all, and a dropdown — all in English, on a page whose headings and button are in Turkish. Once they start typing, the placeholder disappears and the box has no caption at all. A screen reader announces four of them as 'edit text, blank'.

**Why wrong** — A placeholder is not a label: it vanishes on input, it is not read as an accessible name in several AT configurations, and here it is not even translated — these strings bypass `next-intl` entirely while every other string on the same page goes through `t()`. `components/desk/admin-forms.tsx:159` and `:183` (`<input name="currency" defaultValue="USD" maxLength={3} required />`) and `:204`/`:221` (bare `type="date"` inputs) have no caption of any kind. The product already owns the correct primitive — `components/auth/field.tsx`'s `FieldFrame`, with `htmlFor`, hint id, error id and `aria-describedby` — and the desk and admin areas simply never adopted it.

**Fix** — Rewrite components/desk/admin-forms.tsx, deal-detail-forms.tsx, execution-forms.tsx, consent-forms.tsx, pipeline-forms.tsx and the three admin pages over `FieldFrame`/`Field` from components/auth/field.tsx, adding the missing strings to messages/en/desk.json and messages/tr/desk.json. That single change supplies the label, the `htmlFor` pairing, the required marker and the `aria-describedby`/`aria-invalid` wiring for all 45 desk controls at once.

### 68. A register form rejected by validation shows no banner at all, and only 16 of its ~55 fields can display an error

🟡 MINOR · OVERSTATED · `components/register/form.tsx:69`

**Scope** — The missing `invalid` banner is real across 9 `<RegisterForm>` instances. In commitment-form 20 of ~87 rendered controls can display a field error, not 16 of ~55 — and `endsOn`, the example given, is one of the 20 that can.

**You see** — A `finops` seat on /register/commitments/new fills the terms form — five sections, a PDF Order Form, and a page/quote/unknown clause row per term — and submits. Zod rejects `endsOn`. The banner area renders nothing (`invalid` returns `null`), `endsOn` has no `<FieldError>`, and React has just reset all ~55 controls and cleared the file picker. The page looks exactly as it did before the click.

**Why wrong** — `Banner` bails on `invalid` by design — `if (state.status === 'idle' || state.status === 'invalid') return null` — on the assumption that every field renders its own `<FieldError>`. Only 4 fields in the largest form do. The comment at components/compliance/compliance-form.tsx:102-107 states the rule this violates: 'A rejected input is an ANSWER, not silence (COMMON §9: an error is never turned into an empty result).' The file input at commitment-form.tsx:216 makes the loss unrecoverable without re-selecting the PDF, and nothing tells the user that.

**Fix** — Render an `invalid` branch in `register/form.tsx`'s `Banner` that names the offending fields in prose (not raw keys) and links to the first one, and route every `Labelled`-only control in commitment-form.tsx through `Term` (or add `<FieldError>` beside it) so every field can speak. Separately, warn next to the file input that the selection must be re-made after a rejected save until the reset issue is fixed.

### 69. The offer-ladder submit button always reads "offered" regardless of the outcome chosen two controls above it, and the never-list toggle string-concatenates an English `un-` onto a translated label

🟡 MINOR · CONFIRMED · `components/desk/admin-forms.tsx:76`

**Scope** — 2 controls on /desk/providers/[p]; both are the only affordance for their action.

**You see** — A `broker` recording that a provider *declined* rung 3 picks "declined" from the outcome select and then has to press a button labelled "offered" ("teklif edildi" in Turkish) to save it. On the same page, the un-toggle of the never-list flag reads "un-never list" in English and "un-asla-listelenmeyecekler" in Turkish.

**Why wrong** — `labels.rungOffered` is a past-participle state name ('offered' / 'teklif edildi'), not an action, and it is bound to the submit button irrespective of what the `outcome` select holds — so the button contradicts the form's own input half the time. The `un-` prefix is a code-level concatenation onto a `t()` result, which produces a non-word in both locales and cannot be translated.

**Fix** — Add `providers.logRung` ('Log this rung' / 'Bu basamağı kaydet') and `providers.unNeverList` ('Allow listing again' / 'Yeniden listelemeye izin ver') to messages/{en,tr}/desk.json and use them as the two button labels instead of reusing the option names and prefixing `un-`.


---

## The action surface — what you can actually do

The inventory of verbs, and how buried each one is.

*15 findings — 2 blocker, 11 major, 2 minor*

### 70. Impersonation is a one-way door: "Stop impersonating" has no UI, and the shell has no sign-out either

🔴 BLOCKER · CONFIRMED · `lib/actions/auth/impersonate.ts:47`

**Scope** — 0 of 22 <Shell> JSX call sites pass aside or userActions (not 12); everything else as claimed

**You see** — An `ops_admin` clicks Impersonate on /admin/users, becomes (say) a `finops` seat whose areas are ['register','market'] — cannot reach /admin any more, has no Stop button, and has no sign-out anywhere in the chrome. The only exit is typing /en/settings/security in the URL bar, or clearing cookies.

**Why wrong** — `stopImpersonatingAction` is exported, registered at lib/actions/auth/registry.ts:47 with `permission: null` (anyone may call it) — and no file under app/ or components/ imports it. `components/app/shell.tsx:88` documents the slot for it verbatim — "Header slot after the org switcher: sign-out, impersonation notice" — and `userActions` at :91 is "Sidebar slot under the signed-in block". Both are optional props and every one of the 12 `<Shell ...>` call sites (desk-frame:60,70, settings-frame:72, admin-frame:42,52, onboarding-frame:37, customer-gate:128, compliance/frame:44,54, regulator-frame:37,47, provider-frame:75,84, index-frame:120,140) spreads `{...shell}` and passes neither. The …

**Fix** — Add a `<StopImpersonatingButton>` (mirror components/admin/impersonate-button.tsx) and a `<SignOutButton>` to the shell's user block, passed as `userActions` from `authedShellData` — not from each frame. Render the stop button whenever `session.impersonatedBy` is set, with a persistent banner in `aside` naming the impersonated user. Both must be in `components/app/shell.tsx` so all 8 areas get them; today a provider, staff, index or regulator seat has no sign-out at all, because /settings/security is behind `customerOnlyGate` (components/auth/settings-frame.tsx:64).

### 71. The affordance-honesty pattern is implemented in 2 areas of 8 — 42 of 48 seated action pages show controls to seats that cannot use them

🔴 BLOCKER · OVERSTATED · `components/desk/desk-frame.tsx:54`

**Scope** — 35 ungated action pages with a real refusal (the 7 Admin pages are unreachable by any seat lacking the verb); 13 is the count of DIRECT '@/lib/auth/access' importers, 33 further pages gate via frame.can

**You see** — An `ops_admin` on /compliance/kyb/{orgId} sees Approve / Defer / Reject; they hold `compliance.read` and none of `compliance.kyb.decide`, so all three refuse. A `provider_viewer` on /provider/carve-outs fills in the whole carve-out proposal and is refused on submit. A `finops` on /market/nda sees Accept. A `desk` seat on /desk/instruments sees Change mode. Same story on 42 screens.

**Why wrong** — `components/register/frame.tsx:69` puts `can: (p) => (session ? can(session, p) : false)` on the page context, and 20 register call sites use it (`page.can('register.commitment.write')` etc.). `components/index/index-frame.tsx:86` does the same (`ctx.can(…)`, 18 call sites). The other four frames — desk-frame.tsx, compliance/frame.tsx, admin-frame.tsx, provider-frame.tsx — each import only `getSession` and `areaGate`, expose no `can`, and their pages therefore have nothing to ask. The area gate is coarse: the Compliance area is open to `compliance, head_compliance, ops_admin, officer_ceo, officer_cto, officer_fin` (lib/nav/compliance.ts:10) and 4 of those 6 hold zero `compliance.*` decision …

**Fix** — Give desk-frame, compliance/frame, admin-frame and provider-frame the same `can` on their context object that register/frame.tsx:69 already builds, then wrap each control in it — starting with the 42 pages listed by area above. For the Market, add `can` to `MarketGate` in app/[locale]/(customer)/market/_components/market-frame.tsx:36 and use it on /market/nda, /market/payment-method, /market/browse, /market/rfq/new, /market/rfq/[id], /market/settlements, /market/listings, /market/evidence/[packId].

### 72. A settlement can be collected but never refunded — `refundAction` is the sole caller of `refund()` and no UI imports it

🟠 MAJOR · OVERSTATED · `lib/actions/transfers/settlement.ts:24`

**Scope** — 2 of the 4 refund reasons (expired, failed_execution) refund automatically via lib/jobs/transfers.ts → core/exits.ts:100,128. Only 'refused' and 'withdrawn' are stranded, and only those lack any path.

**You see** — A `desk` or `desk_lead` seat on /desk/executions/{sliceId} sees "Settle now" and "Complete pack" and no way to reverse anything. When a buyer is owed money back — refused consent after collection, failed execution, expiry — there is no control in the product that returns it. The `settlement.refund`, `settlement.collect` and `slice.exit.refunded` verbs are all in the desk role's matrix, so the seat is told it has the authority and given no button.

**Why wrong** — `lib/actions/transfers/settlement.ts:24` is the only wrapper around `refund`, and a full-repo scan of app/ + components/ finds no import of `refundAction`. The only other importers of core/settlement are lib/queries/transfers/slice.ts (reads `settlementBlockers`) and lib/jobs/transfers.ts:31, which imports `settle` and not `refund`. So no page, no component and no job can reach it.

**Fix** — Render `refundAction` on app/[locale]/(staff)/desk/executions/[sliceId]/page.tsx beside the existing settle/pack forms, gated by `can(session, 'settlement.refund')` the way :56-57 already gate those two, with a reason select bound to the `RefundReason` enum. Same treatment for `withdrawAction` / `expireAction` on the slice.

### 73. The Appeals queue can never receive an appeal: `fileAppealAction` has no UI and requires the decider's own permission

🟠 MAJOR · OVERSTATED · `lib/actions/compliance/appeals.ts:41`

**Scope** — 2 inserts of compliance.appeal (appeals.ts:31 and db/seed/compliance.ts:249), not 1. The defect is the absent filing form — the permission choice is documented intent at appeals.ts:1-6.

**You see** — A `head_compliance` seat clicks "Appeals" in the Compliance sidebar, or the "Appeals" tile on the /compliance dashboard, and gets a queue that is structurally always empty. A customer whose organisation was stepped up the sanctions ladder has no screen anywhere in the product from which to appeal it.

**Why wrong** — Two faults stack. (1) No page or component imports `fileAppealAction`, and `insert into compliance.appeal (tenant_id, sanction_event_id, filed_by)` appears exactly once in the whole repo, in that action. (2) `lib/actions/compliance/registry.ts:32` declares its permission as `compliance.appeal.decide` — the verb held by `compliance` and `head_compliance` only — so even if it were wired up, the suspended customer who is supposed to file could not, and the only people who can file are the people who decide.

**Fix** — Either give appeals a customer-side filing surface (a form on the suspended tenant's Register or Settings page) under a new `compliance.appeal.file` verb held by `owner`, and re-point registry.ts:32 at it; or delete `fileAppealAction`, the "Appeals" nav item (lib/nav/compliance.ts:42), the appeals tile (lib/queries/compliance/overview.ts:91) and app/[locale]/(staff)/compliance/ladder/appeals/page.tsx. Do not ship a queue whose only producer is dead.

### 74. The halt form offers all 7 scopes to every seat and checks the permission only after submit — the textbook late failure

🟠 MAJOR · OVERSTATED · `components/compliance/halts-decision.tsx:14`

**Scope** — Dead options per role: compliance 5/7, head_compliance 1/7, ops_admin 6/7, officer_ceo 1/7 (not 2), officer_cto 1/7 (not 2), officer_fin 2/7 (not 3), and desk / desk_lead 7/7 (unlisted)

**You see** — A `compliance` seat on /compliance/halts during an incident picks scope "all", types the trigger narrative into the required textarea, submits — and gets `permission_denied`. They hold only `halt.seller`, `halt.settlement_run` and `halt.restore`. The dropdown told them otherwise, in the one screen where seconds matter.

**Why wrong** — `HALT_SCOPES` is a client-side literal listing every scope, rendered unconditionally as `<option>`s. The action deliberately runs with `permission: null` and resolves the scope-specific verb inside the handler, after zod validation of the whole payload — the file's own comment calls this "the one place a dynamic-by-row permission is genuinely needed", which is true of the *action* and is exactly why the *form* must be filtered.

**Fix** — Pass the permitted scopes into `<HaltForm>` from app/[locale]/(staff)/compliance/halts/page.tsx — `HALT_SCOPE.filter((s) => can(session, HALT_PERMISSION[s]))`, exporting `HALT_PERMISSION` from lib/actions/compliance/halts.ts:20 — and render only those options. If the list is empty, render the page without the "New halt" section instead of an empty select.

### 75. "New listing" has six ungated entry points across four screens plus the sidebar; only the destination checks the permission

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/market/page.tsx:79`

**Scope** — 4 of 6 standing entry points are ungated; 1 (commitments detail) is honoured; 1 (sidebar) declares permissions that shell-data.ts never reads

**You see** — A `finops` seat opens /market: a bordered accent "New listing" button sits against the h1, a second one is the empty-state CTA, a third is "New listing" in the sidebar, and /market/listings repeats both of its own. Every one of the five lands on a page that renders `<Refusal code="permission_denied" … {t('wizard.signingOfficerOnly')}/>`. Only `signing_officer` holds `listing.create`.

**Why wrong** — The permission is checked once, at app/[locale]/(customer)/market/listings/new/page.tsx:112, after the click. The nav item declares `permissions: ['listing.create']` and nothing reads it. The four page-level links declare nothing. The one honest site is market/listings/[id]/page.tsx:285, which does wrap its ask form in `can(gate.session, 'listing.create')` — proving the pattern was known and applied once out of six. Worse, app/[locale]/(customer)/register/commitments/[id]/page.tsx:114 puts a sixth "List slice" link into the *Register* area, gated only on data (`canList` at :62 = listable && daysRemaining && verified && !promotional) — so a `finance`, `engineer` or `viewer` seat, whose …

**Fix** — Make /market/listings the single home of the action: keep the one `aside` button there, gate it on `can(gate.session,'listing.create')`, and delete the duplicate on /market/page.tsx:79, the sidebar item at lib/nav/market.ts:19, and both empty-state CTAs (let the empty state say why instead). Change register/commitments/[id]/page.tsx:114 to `canList && page.can('listing.create')` so a register-only seat never sees a door into the Market.

### 76. Settings has no door: four of its six pages are reachable only from inside Settings, and no menu anywhere links to Settings

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:45`

**Scope** — 6 settings pages. 2 (`billing`, `payout`) appear in the Register sidebar under a group called "Governance" and render the *Register* frame. 4 (`org`, `members`, `roles`, `security`) appear in exactly one place — `components/auth/settings-frame.tsx:38-43` — which only renders once you are already on a settings page. 0 of 81 nav items and 0 of 91 ⌘K entries point at them.

**You see** — An `owner` who wants to invite a colleague, change the org's legal name, or turn on MFA cannot get there. Nothing in the sidebar, the area switcher, the ⌘K palette or the user block leads to /settings/members. Clicking "Billing" in the Register rail lands on a page that renders `RegisterFrame` — so the Settings tab bar does not appear there either, and the chain dead-ends.

**Why wrong** — The settings tab bar is a `PageTabs` inside `SettingsFrame`, and `SettingsFrame` is only mounted by /settings/org, /settings/members, /settings/roles, /settings/security. The two pages listed in the Register nav — billing and payout — deliberately use `RegisterFrame` instead (billing/page.tsx:31-37, payout/page.tsx:31), so the one navigable entry to the /settings/* namespace does not carry the tabs that reach the rest of it. The palette cannot rescue it: `components/app/shell-data.ts:53-59` builds it from `NAV.flatMap`, and no NAV item names a settings route except those two.

**Fix** — Add a Settings entry to the shell that is not an area: a link in the sidebar user block (the `userActions` slot at components/app/shell.tsx:187, unused today) pointing at routes.settings.org, plus the four tab routes as ⌘K entries. Then move billing and payout onto `SettingsFrame` and out of the Register "Governance" group — a payout account is not register governance, and the group heading lies about where the route lives.

### 77. Two of the five roles that get the Market area hold zero market permissions, and the area's 11 menu items are split across two mutually exclusive jobs

🟠 MAJOR · CONFIRMED · `lib/queries/auth/shell.ts:35`

**Scope** — owner holds 3 market-area verbs (listing.withdraw, slice.withdraw, acknowledgement.sign), not 2; everything else as claimed

**You see** — A `finops` seat sees "Market" in the area switcher, opens it, and gets an eleven-item menu — Overview, Listings, New listing, Quotes, Signatures, Browse, Requests, Payment method, NDA, Settlements, Fee invoices — of which not one leads to an action they can perform. A `buyer_officer` gets the same eleven and can act on four (Browse, Requests, Payment method, NDA). A `signing_officer` gets the same eleven and can act on a different four. Nothing on screen says which four are yours.

**Why wrong** — `AREAS_BY_ROLE` grants `market` to owner/admin/finops/signing_officer/buyer_officer. Checking `PERMS` in lib/auth/roles.ts: `admin` = register verbs + settings.org/members/security only; `finops` = register verbs only. Neither carries `listing.*`, `rfq.*`, `quote.*`, `nda.accept`, `payment_method.write`, `signature.sign` or `slice.withdraw`. The sidebar is built from a static registry (lib/nav/market.ts) whose two groups — `market-common.nav.sell` and `market-common.nav.buy` — encode the split correctly and are then shown in full to everyone, because nothing filters `NavItem.permissions`.

**Fix** — Drop `market` from `admin` and `finops` in AREAS_BY_ROLE — a seat with no verb in an area should not be given the tab — and populate `permissions` on all 9 non-overview market nav items (`listings`→listing.create|listing.withdraw, `quotes`→quote.submit, `signatures`→signature.sign, `browse`/`rfq`→rfq.create, `paymentMethod`→payment_method.write, `nda`→nda.accept). Then make `components/app/shell-data.ts:43` filter on `permissions` as well as `devOnly`, so the `buyer_officer` menu is four items and the `signing_officer` menu is four different ones.

### 78. The same operation lives in two menus under two permissions: /desk/instruments and /admin/instruments both change an instrument's mode

🟠 MAJOR · CONFIRMED · `lib/actions/desk/instruments.ts:1`

**Scope** — The control is shown on every non-standardised rule; standardised rules render a disabled note (desk page :53-55). Otherwise as claimed.

**You see** — Seven of the eight roles in the Desk area — `desk`, `desk_lead`, `compliance`, `head_compliance`, `officer_ceo`, `officer_cto`, `officer_fin` — see "Instruments" in the Desk rail, open it, see a "Change mode" button on every standardised rule, and are refused on every click. The one role that can use it, `ops_admin`, also has the same control at /admin/instruments under a different menu with a different label ("Instrument rules"), so for them the function has two homes and for everyone else it has none.

**Why wrong** — `lib/actions/desk/instruments.ts` asserts `desk.instrument_rule.write`; `lib/actions/admin/instruments.ts` asserts `admin.instruments`. Both are held only by `ops_admin` (lib/auth/roles.ts PERMS: ops_admin is the sole holder of `desk.instrument_rule.write`, and the only holder of any `admin.*`). Neither page checks before rendering — /desk/instruments:57 renders `<ChangeModeForm>` inside the row's ternary on `r.marketForm === 'standardised'`, a data condition, and /admin/instruments:47 renders `<AdminForm action={changeInstrumentModeAction} …>` unconditionally.

**Fix** — Delete `lib/actions/desk/instruments.ts` and the `/desk/instruments` page and nav item; keep the Admin copy as the single home and rename its nav label to "Instrument rules" to match the page title. If the Desk genuinely needs a read of instrument rules, leave a read-only table with no form and no `desk.instrument_rule.write` verb — that verb is ops_admin's alone and does not belong in a desk menu.

### 79. The Desk's landing page is a 28-metric investor sheet with no link to any of the desk's fifteen destinations

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/desk/page.tsx:87`

**Scope** — 14 unreachable destinations (the 15th is the page itself); 'desk.matching' is not a nav item

**You see** — A `desk` seat signs in, lands on a page titled "Weekly review" — days-to-filing, emails sent, calls held, listings attested, median days to consent, fill rate, buy/sell ratio, quote dispersion — and has no idea where today's work is. Their queue (Deals, Leads, Listing pipeline, Consents) is only in the rail, under group headings the page never mentions. The five "Market five" counters on this page describe listings and slices without linking to a single one.

**Why wrong** — This is the mirror of the Admin/Compliance defect: those dashboards are nothing but the menu, this one is nothing but numbers. Neither answers "what do I do now". The area's own name compounds it — `desk.nav.friday` resolves to "Weekly review" and `desk.friday.title` to "Weekly review", so a seat clicking the area tab labelled "Desk" arrives at a page called something else entirely, in a group called "Overview".

**Fix** — Split the page. Make /desk a work queue — open deals by stage, listings awaiting attestation or precheck, consent letters overdue — each row linking to routes.desk.deal(id) / routes.desk.matching(id) / routes.desk.consent(id), with `can()` on the row actions. Move the 28 metrics to a new /desk/friday page, keep "Weekly review" as its nav label, and give routes.desk.root a nav item labelled "Desk" so the area tab and the landing page share a name.

### 80. Eleven registered server actions have no UI at all — the registry says they are part of the product and nothing submits them

🟠 MAJOR · CONFIRMED · `lib/actions/transfers/exits.ts:15`

**Scope** — 11 of 150 exported *Action functions (7.3%), not 11 of 159. Two of the three 'only path' cases hold (fileAppealAction, createDealAction); refundAction does not.

**You see** — Nothing — which is the point. Three of them are the only path to their operation (`refundAction`, `fileAppealAction`, `createDealAction` — a deal can only be opened from an existing lead, never from scratch), so those capabilities do not exist. The other eight are dead duplicates of a path that does work, which makes the registry an unreliable answer to "what can this product do".

**Why wrong** — Full list with module: `withdrawAction`, `expireAction`, `failExecutionAction` (transfers/exits.ts:15,23,29 — `withdrawListing`/`withdrawSlice` are reached instead via market-seller/listing.ts:19; `expire`/`failExecution` only via the scheduled job at lib/jobs/transfers.ts:30), `refundAction` (transfers/settlement.ts:24 — no alternative path, reported separately), `enterPrintAction` (transfers/evidence.ts:21 — the transition is reached instead from lib/actions/index/intake.ts:43), `acceptQuoteAndMatchAction` (transfers/match.ts:31 — buyers go through market-buyer/rfq.ts `acceptQuote` instead), `createDealAction` and `advanceStageAction` (desk/deals.ts:41,77 — `advanceStage` is reachable …

**Fix** — Three buckets. Wire up: `refundAction` (desk executions), `fileAppealAction` (customer side, new verb), `createDealAction` (a "New deal" form on /desk/deals), `removeProviderAccountAction` (/onboarding/providers and /register/sources), `stopImpersonatingAction` (shell). Add a non-drag path: a stage select beside `moveDealStage` on components/desk/deal-board.tsx bound to `advanceStageAction`, since drag-and-drop is the only way to advance a deal today. Delete: `withdrawAction`, `expireAction`, `failExecutionAction`, `enterPrintAction`, `acceptQuoteAndMatchAction` and their registry rows — each …

### 81. Seventy of the 81 sidebar items do not even declare a permission, so five areas render an identical menu to every seat in them

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:14`

**Scope** — 81 nav items across 8 areas. 11 declare `permissions` (9 in admin.ts, 1 in index_area.ts, 1 in market.ts) and none of the 11 is enforced. 70 declare nothing: register 16/16, desk 15/15, compliance 14/14, provider 4/4, regulator 1/1, market 10/11, index 10/11.

**You see** — A `viewer` seat (one verb: `register.read`) and an `owner` seat (thirteen verbs) get byte-identical sixteen-item Register menus, including "CSV upload", "Attribution", "Billing" and "Payout", all of which refuse the viewer. A `provider_viewer` (one verb: `provider.read`) gets the same four-item menu as an `account_owner`. A `desk` seat and an `officer_ceo` get the same fifteen-item Desk menu though the officer holds no desk write verb at all.

**Why wrong** — This is the structural half of the affordance problem, complementing the per-page half. `NavItem.permissions` is documented at lib/nav/types.ts:13 as "Shown only when the session holds this permission (any of)" and nothing reads it, but the deeper issue is that almost nobody populates it either — so even fixing the filter in shell-data.ts would change only 11 of 81 items. The five area files that declare nothing are exactly the five areas whose pages also skip `can()`, so a seat gets no signal at either level.

**Fix** — Populate `permissions` on every item whose page's controls need a verb — at minimum the 40 write-facing items across register, desk, compliance, provider and market — then make `components/app/shell-data.ts:43` filter `i.permissions` against the session alongside `devOnly`, and rebuild `palette` from the already-filtered `areas`/`nav` in `authedShellData` rather than from raw `NAV`. Items that are purely read (Overview, Timeline, Audit trail, Reconciliation) declare nothing and stay for everyone.

### 82. The eight area labels do not describe eight jobs: the shortest honest grouping is five, and six current labels are wrong

🟠 MAJOR · OVERSTATED · `lib/routes.ts:186`

**Scope** — 8 areas / 81 items / 131 pages and all six label defects confirmed. Only 8 of the claimed 14 artefact-named items are evidenced. The 91/40 action-vs-read-only split is unsubstantiated — 34 pages import lib/actions directly.

**You see** — The founder's sentence, verbatim: you cannot tell what is happening on which menu. Fourteen of the 81 items are named after an internal artefact ("Weekly review", "Reference set", "TM tuning log", "Amber holds", "Carve-outs", "Lease screen", "Attribution", "Concentration") rather than a task, and three areas open onto a page called "Overview".

**Why wrong** — The eight areas are org-chart divisions, not jobs. `AREAS_BY_ROLE` already proves it: no role holds more than three areas, and every role's set is contiguous — `desk`/`compliance` staff get {desk, compliance}, benchmark seats get {index} alone, providers get {provider} alone, regulator gets {regulator} alone (one page). So four of the eight "areas" are single-audience silos that never coexist with another, and two (desk + compliance) are always seen together. The honest grouping, verb-first: (1) MY AI SPEND — what I bought, what it is worth, what expires [today's Register, 16 items → ~8]; (2) SELL — list a slice, my listings, my quotes, my signatures [today's Market `sell` group]; (3) BUY — …

**Fix** — Split `market` into two AreaKeys, `sell` and `buy`, with `sell` granted to `signing_officer`+`owner` and `buy` to `buyer_officer`+`owner` in AREAS_BY_ROLE; drop `market` from `admin` and `finops`. Rename the six wrong labels: `desk.nav.friday`→"Desk" for routes.desk.root (move the metrics to a "Weekly review" child), each area root's "Overview"→the noun it actually shows ("Position", "Series", "Queues"), `register.nav.groupGovernance`→"Account" once billing/payout move to SettingsFrame, and delete the duplicate "Instruments" in lib/nav/desk.ts:37. Target ≤6 items per group; register.ts (16 …

### 83. The Admin and Compliance landing pages are one-to-one copies of their own sidebars, under a second set of names

🟡 MINOR · OVERSTATED · `app/[locale]/(staff)/admin/page.tsx:66`

**Scope** — Href duplication 9/9 and 11/11 confirmed; label divergence 4/9 and 6/11 confirmed; compliance rail is 14 items not 13; but every tile carries a live count the rail does not, so the real defect is the two-vocabulary problem, not redundancy

**You see** — An `ops_admin` lands on /admin and reads "Organisations, Users, Instrument rules, Feature flags, Mock control panel, Clock, Jobs, Audit, Demo switch" in a tile grid, while the rail three inches to the left says "Orgs, Users, Instruments, Flags, Mocks, Clock, Jobs, Audit, Demo switch". Same nine places, two vocabularies, zero added navigation. Identically on /compliance: the tile says "Transaction monitoring", the rail says… no, the tile says "TM alerts" and the rail says "Transaction monitoring".

**Why wrong** — This is the founder's complaint exactly — every function has a button on the main dashboard although it is already owned by a menu. The tiles do add one figure each, but the code comment at admin/page.tsx:63-65 shows the double-naming was deliberate ("needs 'Feature flags'/'Mock control panel', not the nav's terse 'Flags'/'Mocks'") which concedes that the nav labels are the wrong ones. `/admin` itself is not in lib/nav/admin.ts at all, so once you leave the hub no sidebar item is ever highlighted and there is no way back except the area switcher.

**Fix** — Pick one name per destination: replace `admin.nav.*` with the page titles ("Organisations", "Instrument rules", "Feature flags", "Mock control panel") and delete the short forms. Then stop duplicating the rail: turn /admin into a status page — the six figures it already computes, rendered as a StatStrip with no links — and add `{ labelKey: 'admin.nav.overview', href: routes.admin.root }` to lib/nav/admin.ts so the hub is itself a nav item. Same on /compliance: keep the counts, drop the `href` from `QueueRow` (lib/queries/compliance/overview.ts:19) and let the rail do the navigating.

### 84. /index/series is an orphan: no nav item, no link from any page, and it duplicates a table the Index overview already renders

🟡 MINOR · CONFIRMED · `lib/nav/index_area.ts:16`

**Scope** — Anchor is lib/routes.ts:135, not :133; otherwise exact

**You see** — An `index_admin` never finds /index/series. They reach a series only through the summary table at the bottom of /index, whose `code` cell is the link. The dedicated list page — which the route map, the file tree and the loading skeleton all imply exists — is unreachable, and if it were reachable it would show the same rows twice in the same area.

**Why wrong** — `lib/nav/index_area.ts` lists publication = overview, intake, reference, methodology, apiDocs and governance = oversight, entity, contributors, coi, licences, cessation. No `seriesList`. A repo-wide grep for `routes.index.seriesList` returns only its own definition. Meanwhile app/[locale]/(index)/index/page.tsx:88-96 renders `<IndexTable … rows={seriesRows(data.summaries, …)} />`, and components/index/series-rows.ts:40 makes each code a link to `routes.index.series(s.id)` — so the overview already is the series list.

**Fix** — Delete app/[locale]/(index)/index/series/page.tsx and `routes.index.seriesList`, and rename the Index overview's `index.nav.overview` item from "Overview" to "Series" — the page's own centre of gravity is the series table, and "Overview" is a label that says nothing (it is used identically in register.ts:17, market.ts:17 and index_area.ts:17 for three different pages).


---

## Vocabulary, labels & comprehensibility

The words. This is the largest single cause of "I cannot tell what this menu does".

*9 findings — 2 blocker, 6 major, 1 minor*

### 85. 60% of the product's enum "glosses" are the code itself, so the one mechanism built to translate jargon translates nothing

🔴 BLOCKER · CONFIRMED · `messages/en/transfers.json:1`

**Scope** — By my own partition: 38 domain-enum gloss tables across 8 message files, 190 entries, 120 identical (63%) — not "235 entries / 19 tables / 11 files / 142 (60%)". Different decomposition, same headline percentage. StateChip render sites: 254 excluding the dev gallery — the claim's number is exact.

**You see** — A buyer_officer on /market/settlements sees the slice state rendered as `consent_requested · consent requested`; a compliance seat on /compliance/ladder sees `clawback · clawback`. The chip is two columns wide and says the same thing twice.

**Why wrong** — components/figure/state-chip.tsx:1-10 states the contract: "Never a bare translated word for an enum: `consented · onaylandı`. The code is what the CSV, the API and the audit trail say; the gloss is what the reader understands." The gloss slot exists precisely so a newcomer never has to decode snake_case. Filling it with the snake_case is an unimplemented feature that looks implemented, which is why nobody noticed: every page passes the lint, every page is unreadable.

**Fix** — Rewrite all 142 identical entries as a short predicate in the reader's language, on the TM5 model: `consent_requested` → "waiting on the provider's written yes"; `failed_execution` → "the provider could not perform the transfer; funds refunded"; `deranked` → "shown lower in the market while under sanction"; `clawback` → "fees already paid are being recovered"; `printed` → "published as an index reference price". Then add a unit test that fails the build when a gloss string equals its key with underscores replaced by spaces — the same shape as the existing `lint:enums` guard in domain/enums.ts.

### 86. 85% of refusal messages tell the user only what failed, never what to do — and every refusal box prints an internal document citation the user cannot look up

🔴 BLOCKER · OVERSTATED · `components/app/refusal.tsx:44`

**Scope** — 208 refusal strings, not 216 (transfers.reason 96 not 105; market-seller.refusals 46 ✓; register.refusals 22 not 24; index.refusal 29 not 27; market-buyer.refusals 15 not 14). Corpus citations: 117 rule-string map entries across 3 files (lifecycle/types.ts 75, market-seller/refusals.ts 39, market-seller/wizard.ts 3), not 204 across 5. The 15% figure is exact.

**You see** — A signing_officer on /market/listings/new whose corridor collapses reads: "REF · corridor_empty — There is no transfer price that leaves both sides better off after fees. The listing is rejected, and there is no override. rule 20 §5 D10 — the floor exceeds the ceiling: no price leaves both sides better off after fees · This refusal is recorded in the audit trail." Three sentences, a three-letter abbreviation, a document reference, and nothing at all about what to change or who to ask.

**Why wrong** — A refusal is the single moment the product is guaranteed to be read carefully, and it is the moment the product says least. Three failures compound: (1) the message describes a state, not a remedy; (2) the `rule` slot always carries an internal corpus citation — "20 §5 D10", "08 §2.4", "ADR-14", "Invariant 23", "19 R1" — and documents 08/19/20, the ADRs and the Invariants exist nowhere in the product; the word "Corpus" appears in messages/en exactly twice, both on /method, with no index and no link; (3) the label is "REF", never expanded anywhere. The product already knows how to do this right in exactly 4 places, which proves the pattern is available and was simply not applied.

**Fix** — Add an `action?: { label: string; href: string }` prop to <Refusal> (below the message, above the rule line, outside the role="alert" element so e2e/journeys/smoke.spec.ts:55 still matches). Give all 184 action-less refusals a `<code>_action` sibling key on the market-buyer.eligibility model. Replace the `rule` slot's raw citation with a plain-English restatement and keep the citation only in the `title` attribute and the audit row — the user needs "a transfer price that pays the seller more than their next-best option and costs the buyer less than list, after fees, does not exist here", not …

### 87. 311 raw enum identifiers reach the DOM in bare <code> with no gloss at all, including the signed-in seat's own role on every page in the app

🟠 MAJOR · OVERSTATED · `components/app/shell.tsx:186`

**Scope** — 323 `<code>` render sites (not 311) across 120 .tsx files excluding /dev/ and state-chip.tsx — but only ~288 are dynamic expressions and not all of those are enum identifiers (many render ids, names, JSON, booleans). 24 of 62 enum families have no gloss table at 80% key coverage (17 at a stricter bar), not 33. The sidebar block reaches ~120 pages, not 131.

**You see** — Every signed-in user, on all 131 pages, sees their identity in the sidebar rendered as `signing_officer` or `head_compliance` or `oversight_independent` — a snake_case token with no English beside it. An ops_admin on /admin/jobs sees a table of 30 rows reading `attestation_repoll`, `three_flagged_days`, `delist_20bd`, `panel_aggregate`. A compliance seat on /compliance/halts sees a card whose heading is `settlement_run` or `secret_reads`.

**Why wrong** — domain/enums.ts:10 sets the house rule: "Enum codes are never translated. The UI renders `<StateChip code gloss>`: the code in mono exactly as it appears here, and a translated gloss beside it." 311 sites skip the component and emit the bare code, so the rule's second half — the gloss — never happens. Worse, 33 enum families have no gloss table at all, so even a site that wanted to use <StateChip> has nothing to pass: ROLE (27 values), PERMISSIONS (117), JOB_KIND (30), HALT_SCOPE (7), PROVIDER_KIND (14), ORG_TYPE (5), KYB_TIER, ACCOUNT_TYPE, FOUR_EYES_KIND, RECON_KIND, PROVENANCE_TAG and 22 more are untranslated everywhere.

**Fix** — Add the 33 missing gloss tables to messages/{en,tr}, starting with ROLE and PERMISSIONS (see the Roles-page finding), JOB_KIND, HALT_SCOPE, PROVIDER_KIND and ORG_TYPE. Then replace every bare `<code>{enumValue}</code>` with `<StateChip code={v} gloss={t(...)}/>`. Add a lint rule mirroring `lint:enums`: a `<code>` whose child is an identifier expression (not a hash, id, url or literal) fails the build. Special cases: `yesNo` at register/commitments/[id]/page.tsx:81 should render "Yes / No / not stated in the Order Form", and `JSON.stringify` at attribution:36 and listings/[id]:196 should …

### 88. The product has no glossary; /method is the nearest thing, it defines only formulas, and it appears in 0 of the 81 sidebar items

🟠 MAJOR · OVERSTATED · `lib/nav/index.ts:13`

**Scope** — The nav facts are exact: 81 items across 8 areas, zero linking routes.method, `nav.items.method` referenced once. But /method is NOT reachable only via ⌘K, and several of the 10 house words ARE defined there.

**You see** — A new finops seat lands on /register and reads "what your AI commitments are projected to strand", sees `strand-v0.1` under the headline number, opens the sidebar and finds "Stranding", "Committed position", "Effective price", "Lease screen", "Attribution" — and there is no link anywhere on the page, or in any of the 81 sidebar items, that defines any of those words. The one page that would help, /method, is reachable only by knowing to press ⌘K.

**Why wrong** — This is the founder's complaint stated exactly: "Even I cannot understand wtf is happening on which menu." The vocabulary is dense by design — it is a financial venue — but density is only workable with a lookup, and there is none. /method is a good document for the wrong problem: app/[locale]/method/page.tsx:115-124 shows it covers exactly 10 computations (dtok-v0, strand-v0.1, spread-v0.1, corridor, screen, ref-v0, fees, lease-v0, ingest-v0, reconciliation). It never defines the nouns the navigation is made of. A grep of app/, components/, lib/, messages/, content/ and docs/ for "glossar" returns one hit, and it is a code comment.

**Fix** — Add /glossary as a real route, add it to nav.items and to the bottom of every one of the 8 sidebars (one shared item, like a footer entry), and seed it from domain/enums.ts plus the 10 undefined house words. Then make every first use clickable: wrap the house words in the area ledes with an InlineLink to the glossary anchor, the same way <Figure> already links `method ↗` (components/figure/figure.tsx:146). Keep /method for the formulas and link it from the glossary rather than the other way round.

### 89. The Roles page — the one screen that answers "who in my company can do what" — is a 240-cell matrix of untranslated snake_case, and its own lede says that is deliberate

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/settings/roles/page.tsx:48`

**Scope** — The 240-cell shape is exact, but two of the five example rows cannot appear. PERMISSIONS is 118 not 117; ROLES is 24 not 27.

**You see** — An `owner` deciding which seat to give a new hire opens /settings/roles and sees columns headed `owner  admin  finops  finance  engineer  viewer  signing_officer  buyer_officer` over rows labelled `listing.transition.consent_precheck`, `slice.exit.failed_execution`, `settlement.payout`, `register.commitment.verify`, `acknowledgement.sign` — 240 dots against 38 identifiers, with no English on the page telling them what any of it means.

**Why wrong** — Access control is the one thing a customer administrator must get right without help, and this page makes the correct decision unavailable: nothing here says that `signing_officer` is the only customer seat that can create a listing, or that `slice.exit.failed_execution` is "mark a transfer the provider could not perform". The lede does not apologise for this — it defends it — and the defence conflates two audiences: the audit trail and the API do need stable codes, but the person reading the matrix is neither. The same page also hard-codes `trading_prohibition_record` at :106 as user-facing copy.

**Fix** — Add `messages/{en,tr}/roles.json` with one plain sentence per role and per permission verb — `signing_officer` → "Signs on the company's behalf: creates listings and signs schedules"; `listing.create` → "Put capacity up for sale"; `settlement.payout` → "Release money to the seller's account". Render the sentence as the primary label with the code in mono underneath, not the reverse. Change the lede to say the codes are shown *beside* the plain names so they can be quoted back to support.

### 90. At least 24 primary buttons name the internal mechanism instead of the outcome, and the seller's 8-step listing wizard is made almost entirely of them

🟠 MAJOR · CONFIRMED · `messages/en/market-seller.json:1`

**Scope** — All 7 quoted CTAs and all 8 step names are verbatim; 4 of 8 wizard steps carry a mechanism CTA, as claimed. One overreach: "all 8 step names are internal nouns" — 7 are; "Review and sign" is an action phrase.

**You see** — A signing_officer selling unused capacity walks a wizard whose steps read Commitment → Slice → Declaration → Attestation → Corridor → Price screen → Consent precheck → Review and sign, pressing buttons labelled "Poll the attestation", "Compute the corridor", "Run the screen" and "Run the precheck". Nothing on any of the four screens says the plain truth: we are checking with your provider that the capacity is really there, then working out what price range can actually clear, then checking that price is legal, then checking someone at the provider is allowed to say yes.

**Why wrong** — This is the founder's "every single fucking thing is a separate button" complaint at the vocabulary layer: the buttons are not just too many, they are named after the subroutine each one invokes. A label should let the user predict the result. "Compute the corridor" predicts nothing; "See what price this can sell at" predicts everything. The ledes beside them already contain the plain explanation — the wizard knows the human sentence and puts it in body copy while the button keeps the machine's name.

**Fix** — Rewrite each label as the outcome, keeping the mechanism in the lede: "Poll the attestation" → "Check the capacity with the provider"; "Compute the corridor" → "Show the price range this can sell in"; "Run the screen" → "Check this price is allowed"; "Run the precheck" → "Check the provider can consent"; "Probe and connect" → "Connect this account"; "Apply the lift" → "Lift the suspension"; "Compute window" → "Publish this day's price". Rename the wizard steps to the question each answers: Which commitment → How much to sell → Your declaration → Provider check → Price range → Price check → …

### 91. Sidebar labels name internal artefacts, disagree with the page titles they lead to, and one heading counts wrong

🟠 MAJOR · CONFIRMED · `lib/nav/register.ts:23`

**Scope** — 81 items across 8 areas is exact. 6 label-vs-title mismatches verified verbatim, not 7 — the 7th cited item (market-common.nav.rfq "Requests" vs "RFQ" elsewhere) is a naming inconsistency, not a label-vs-H1 mismatch. "23 opaque labels" is a judgement call I cannot verify mechanically.

**You see** — A finops seat opens Register and finds a group headed "The four numbers" containing five links; an index_analyst clicks "Overview" and lands on a page titled "Index administration"; a provider_viewer clicks "Inbox" and lands on "Consent requests"; an ops_admin clicks "Orgs" and lands on "Organisations", then clicks "Instruments" and lands on "Instrument rules" — while a desk seat's "Instruments" is a different page with the title "Instruments". Nothing confirms you arrived where you clicked.

**Why wrong** — The sidebar is the product's table of contents; it is the only artefact the founder's complaint names directly. Labels like "Weekly review", "Ladder", "Concentration", "Provenance", "Carve-outs", "Stranding", "Attribution", "Reference set", "Intake", "Corridor" name a document or a data structure the team invented, not a job the reader came to do. And where the label and the H1 disagree, the reader cannot even verify the click worked — the standard cure for an opaque label ("click it and read the title") is broken too. The "four numbers" heading is the clearest proof nobody re-reads this file: lib/nav/register.ts lists position, consumption, stranding, price and lease under it.

**Fix** — Rename the heading to "Your numbers" or list the five. Make every label the task: "Weekly review" → "This week"; "Register ops" → "Customer data health"; "Ladder" → "Sanctions and suspensions"; "Concentration" → "Exposure limits"; "Provenance" → "Where capacity came from"; "Amber holds" → "Prices held for review"; "Carve-outs" → "Standing permissions"; "Stranding" → "What will go unused"; "Attribution" → "Who spent what"; "Reference set" → "Prices behind the index"; "Intake" → "Trades awaiting review". Then make label and H1 identical by construction: have each page read its title from the nav …

### 92. Seven acronyms are used as navigation labels and column headers without ever being expanded in the area that uses them

🟠 MAJOR · CONFIRMED · `lib/nav/compliance.ts:24`

**Scope** — No correction. Every count in this finding is exact — I re-derived all ten independently.

**You see** — A compliance seat's sidebar reads Waitlist / KYB / Re-verification / Sanctions / Provenance / Amber holds / Transaction monitoring / TM tuning log. "KYB" opens a page titled "KYB" with the lede "The queue by tier, and the full picture for one applicant" — the words "know your business" appear nowhere in compliance.json. "SLA clock" appears as a column header on /desk/pipeline and "SLA deadline" on /compliance/kyb with no expansion anywhere in messages/en.

**Why wrong** — An acronym is a compression that only works if the reader has already decompressed it once. The product does expand several of them — but always in a different area from where they are used as the primary label, so the expansion is never seen by the person who needs it. KYB is spelled out only in Onboarding (`onboarding.kyb.title` = "Know-your-business"), which compliance staff never visit; RFQ is spelled out only in `market-common.priceMode.rfq` = "request for quotes", a state gloss, while the buyer's own nav for the same page says "Requests" and market-buyer.json says "RFQ"; TM is spelled out in `compliance.nav.tm` but not in the sibling item `compliance.nav.tmTuningLog` or in …

**Fix** — Follow the `index.nav.coi` precedent: expand in the label, keep the acronym in the page body where space is tight. `compliance.nav.kyb` → "Business checks (KYB)"; `compliance.nav.tmTuningLog` → "Monitoring rule changes"; `desk.nav.referenceFx` → "Currency rates"; `market-common.nav.nda` → "Confidentiality agreement". Expand SLA to "response deadline" everywhere — it is four characters longer and needs no glossary. Reconcile RFQ/Requests: pick one word and delete the other.

### 93. market-buyer.json ships a complete second vocabulary for the ten market pages that is rendered nowhere and disagrees with the live one

🟡 MINOR · CONFIRMED · `messages/en/market-buyer.json:1`

**Scope** — 18 dead label strings confirmed, each duplicated in messages/tr — verified.

**You see** — Nothing directly — which is the problem. Anyone editing the market sidebar's wording finds two candidate files disagreeing with each other ("RFQ" vs "Requests", "Invoices" vs "Fee invoices") and no signal about which one the app reads, so a wording fix lands in the dead file and the UI does not change.

**Why wrong** — Dead copy is how a vocabulary drifts: the live labels come from market-common.nav.* via lib/nav/market.ts, but market-buyer.nav.* looks equally authoritative and is what a developer opening the buyer package would edit first. The same is true of nav.json's group vocabulary — six generic group names (Overview, Data, Analysis, Operations, Governance, Settings) were authored as the shared scheme, then every area invented its own instead, and the original was never deleted.

**Fix** — Delete market-buyer.nav.* and the 8 dead keys in nav.json from both locales, after folding the better wording into market-common.nav ("RFQ" or "Requests" — one of them). Add an unused-message-key check to the existing lint scripts so the next dead vocabulary is caught at authoring time.


---

## Consistency & duplicated patterns

Why no mental model forms: the same act has many appearances.

*13 findings — 2 blocker, 8 major, 3 minor*

### 94. "Submit this form" has eight different appearances; the accent-outline button is copy-pasted verbatim into five files and the design-system Button is used by only 19% of clickables

🔴 BLOCKER · CONFIRMED · `components/desk/desk-form.tsx:88`

**Scope** — 4 byte-identical + 1 near-identical copies; 142 clickables not 137 (<a> is 26); only ~15 genuine product clickables use ui/button once the dev gallery and ui-internal uses are excluded

**You see** — A `signing_officer` submitting an RFQ on /market/rfq/new presses a solid filled dark-on-accent button; the same person on /onboarding/kyb presses a solid full-width button; an `ops_admin` on /admin/users presses a hollow outlined uppercase mono button; a `compliance_officer` on /compliance/halts presses a hollow outlined button of a different width. Four screens, four visually unrelated controls, all meaning "commit this". Nothing in the interface teaches what a button looks like.

**Why wrong** — A design system only pays for itself when one act has one appearance. Five verbatim copies of the same class string means a change to the primary action must be made in five files plus sixteen page-level strings, so they have already drifted (compliance/waitlist-decision dropped `self-start`, compliance/kyb invented text-[10.5px]). More importantly the user cannot build the rule "filled = commits, hollow = navigates": the app uses both for both.

**Fix** — Add one `<SubmitButton>` to components/app/ that renders `<Button variant="default" size="default">` with useFormStatus, export it from components/app/index.ts, and delete the SubmitButton definitions in desk-form.tsx, admin-form.tsx, provider-form.tsx, compliance-form.tsx, waitlist-decision.tsx and auth/form-parts.tsx. Replace components/register/links.tsx ActionLink and the 16 page-level accent-outline strings with `<Button asChild variant="outline"><Link …></Button>`. Fix the size rule to exactly two: `default` for a page action, `sm` for an in-row action; delete the `lg` and `10.5px` …

### 95. Settings has no home in any menu: four of its pages are reachable only from each other, while two /settings/* URLs live in the Register sidebar and render Register chrome

🔴 BLOCKER · CONFIRMED · `components/auth/settings-frame.tsx:37`

**Scope** — Six pages under /settings. `routes.settings.org|members|roles|security` are referenced from exactly one place in the whole codebase besides their own page files — the TABS array at settings-frame.tsx:37-42. Zero references in lib/nav/*.ts (81 nav hrefs), zero in components/app/shell.tsx, shell-data.ts or mobile-nav.tsx. `routes.settings.root` ('/settings') is declared at lib/routes.ts:61 and linked from nowhere; …

**You see** — An `owner` seat on /register sees a sidebar group "Governance" containing Audit trail, Billing, Payout. Clicking Billing lands on /settings/billing — still inside the Register sidebar, with no settings tabs. The same person wanting to add a teammate needs /settings/members, which appears in no sidebar, in no ⌘K result (shell-data.ts:53 builds the palette from NAV only), and on no dashboard. They can only reach it by typing the URL, or by first landing on /settings/billing — which does not link there either.

**Why wrong** — This is the founder's complaint stated exactly: an action "owned by another menu" has its button in the wrong menu, and the menu it should own has no entry point at all. Two chrome idioms (a sidebar for 125 pages, a horizontal tab strip for 4) exist for the same product, and the URL prefix /settings no longer predicts which one you get.

**Fix** — Create lib/nav/settings.ts as a real NavArea (or, better, fold Settings into an account menu in components/app/shell.tsx) listing org, members, roles, security, billing, payout; delete the TABS array and have SettingsFrame take its tabs from that registry. Move billing/payout onto SettingsFrame and remove lines 45-46 from lib/nav/register.ts. Either give /settings a page or drop `routes.settings.root`.

### 96. The Admin and Regulator areas — 12 pages, 15 lists — never use <DataTable>; every list is a hand-rolled <table className="dt">, so they lose column widths, the observation stamp, sorting, pagination and the shared empty sentence

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/admin/users/page.tsx:31`

**Scope** — 22 hand-rolled dt tables repo-wide, not 23; the 12-page / 15-list Admin+Regulator figures are exact

**You see** — An `ops_admin` on /admin/users gets a table whose columns re-flow every time a long organisation name appears in a row, with no "as of" stamp, no quality legend, no sort arrows and no row count. The same person on /desk/consents gets fixed column widths, a frozen first column, a stamped caption and a row count. Same job, two different table behaviours, and the Admin one is the degraded copy.

**Why wrong** — components/desk/desk-table.tsx:12-16 documents exactly what the hand-rolled version loses: "a <colgroup> width on every column (without one a long provider name in row 4 moves every column in every other row), `clip` on the text columns that can run long, the caption with its stamp and quality legend, a named scroll region a keyboard can reach, and a toolbar rail inside the panel for the row count". That fix was applied to Desk and never to Admin or Regulator.

**Fix** — Add components/admin/admin-table.tsx as a DeskTable-shaped adapter over <DataTable> (columns with `width` and `clip`, caption `{observedAt}`, `labels` from common.table, `emptyText`) and convert the 10 admin tables and 5 regulator tables to it. Delete the raw <table className="dt"> markup from those 12 pages.

### 97. Compliance renders the queue you act on as a stack of cards and the archive of the same records as a table, on the same screen; every other staff area uses a table for both

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/compliance/halts/page.tsx:65`

**Scope** — 10 queue-card stacks across 9 pages (kyb/[orgId]:74 is a record panel, not a queue); 18 ComplianceTable call sites, not 11

**You see** — A `compliance_officer` opening /compliance/halts sees "Open" as a vertical stack of bordered cards with the decision forms inside them, and directly below it "Restored" as a dense sortable table of the same kind of record. There is no rule to learn: the shape of a list does not tell you whether it is a queue, an archive, or which area you are in.

**Why wrong** — Shape is the strongest signal a list gives. When the same domain object is a card here and a row there, and the difference tracks the author rather than the meaning, the operator has to re-read every screen from scratch. This is the structural half of "I cannot understand what is happening on which menu".

**Fix** — Pick one shape per meaning and apply it area-wide. Recommended: every queue is a <ComplianceTable> with the decision form in a last "action" column (the pattern app/[locale]/(staff)/admin/users/page.tsx already uses for AdminForm-in-a-cell), and cards are reserved for the single-record detail page. Convert the 11 `pnl p-4` stacks; where a card genuinely carries too many fields for a row, route to a detail page instead.

### 98. A refusal looks like two different things depending on whether it came from a page or from a form: <Refusal> renders a tinted alert with an icon on 34 surfaces, six hand-rolled Banner copies render the hairline outline that <Refusal> was rewritten to replace

🟠 MAJOR · OVERSTATED · `components/desk/desk-form.tsx:52`

**Scope** — 5 hand-rolled refusal renderers (all 5 byte-identical), not 6 with 4 identical; 28 files delegate to <Refusal>, not 1

**You see** — A `finops` seat refused when opening /compliance/ladder sees a rose-tinted panel with a warning circle, the REF code and the rule. The same seat refused after pressing a button inside a desk form sees a thin hairline box, no fill, no icon, in the same rose — visually a caption rather than a stop. The louder failure is the one they can act on; the quieter one is the one that just happened to them.

**Why wrong** — components/app/refusal.tsx:9-11 records that the outline-only treatment was a defect and was deliberately replaced: "it was an outline-only box in --critical with no fill and no icon, which read as a hairline rather than as a refusal. Now a tinted field with a rose rail and a mark". The fix landed on the shared component and was never propagated to the five per-area Banners, which still render the pre-fix markup.

**Fix** — Rewrite the five per-area `Banner` functions to delegate to `<Refusal>` (as components/auth/form-parts.tsx:41 already does), passing code/rule/message/auditId. Keep the ActionState branching local; move all markup to components/app/refusal.tsx. Preserve the constraint documented at refusal.tsx:11-15 (no wrapper element between role="alert" and the <code>) so e2e/journeys/smoke.spec.ts:55 still matches.

### 99. Nine record pages give the user no way back to the list they came from, and four of the eight area frames cannot render a breadcrumb at all because they never accept the prop

🟠 MAJOR · CONFIRMED · `components/admin/admin-frame.tsx:53`

**Scope** — 22 in-app pages carry a dynamic record segment; 13 pass `crumbs`, 9 pass nothing. `components/app/page-header.tsx` supports crumbs and four frames forward it (desk, register, market, index) — but admin-frame, regulator-frame, provider-frame and compliance/frame have no `crumbs` prop in their signature, so their 30 pages can never have one. Within the frames that do support it, coverage is 6/21 desk pages, 3/16 …

**You see** — A `compliance_officer` who clicks an organisation from the KYB queue lands on /compliance/kyb/{orgId} with a title, a lede and no trail — no crumb, no back link, and the KYB nav item is not highlighted for that URL. The only way back to the queue is the browser Back button. The same person on /desk/deals/{id} gets a full `Desk / Deals / …` trail. On /signatures/{documentId} they get both a trail and a separate "back" link in the header.

**Why wrong** — components/index/index-frame.tsx:133-136 already states the principle and implements it automatically: "Fifteen routes deep, an administration console that never says where you are is a console you get lost in. Every page below the root carries the trail" — deriving crumbs from `current` with no per-page work. Four other frames simply never got the prop, and the four that did made it opt-in, so it is applied at random. Three different "how do I get back" idioms (crumbs, an `aside` link, nothing) coexist.

**Fix** — Copy index-frame.tsx:136's derivation into a shared helper (e.g. `crumbsFor(area, current, title)` in components/app/page-header.tsx) and call it from all eight frames, so every page below an area root gets a trail with no per-page opt-in. Then delete the ad-hoc `aside={<Link …>back</Link>}` at app/[locale]/(customer)/signatures/[documentId]/page.tsx:56 and the duplicate back links on market/rfq/[id] and market/listings/[id]. Delete components/ui/breadcrumb.tsx.

### 100. Fifteen of 53 sidebar items are labelled with a different word from the heading on the page they open

🟠 MAJOR · CONFIRMED · `messages/en/admin.json:188`

**Scope** — 15 mismatches confirmed, but against 81 href-bearing nav items = 19%, not 28% of 53

**You see** — A `provider_ops` seat clicks "Inbox" in the provider sidebar and arrives at a page headed "Consent requests". An `ops_admin` clicks "Mocks" and arrives at "Mock control panel". After the click there is nothing on screen that carries the word they clicked, so they cannot confirm they landed where they meant to, and they cannot describe the destination to a colleague with one name.

**Why wrong** — The nav label and the H1 are the same promise made twice. When they differ, the sidebar stops being an index of the product and becomes a second vocabulary to learn. The ⌘K palette makes it worse: components/app/shell-data.ts:57 builds palette entries from `t(i.labelKey)`, so search finds "Mocks" but never "Mock control panel", and the page itself is unsearchable by its own title.

**Fix** — Make the page title the single source: set `nav.<x>` equal to `<x>.title` for all 15 in messages/en and messages/tr, or delete the `nav.*` strings and have lib/nav/*.ts point `labelKey` at the page's own title key. Where a nav label is genuinely too long for the 232px rail (--rail), shorten the page title too rather than keeping two names. Update admin.spec.ts:75, which currently asserts the divergence.

### 101. The same "grid of clickable area tiles" is built three different ways, and whether the whole tile or only its label is the click target changes between them

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/admin/page.tsx:91`

**Scope** — 110 <StatTile> instances across 30 files, none of which is clickable as a whole (stat-tile.tsx takes no `href`/`onClick`). Against them, 10 hand-rolled `.pnl pnl-int` link-tiles on the Admin hub that look like StatTiles and ARE clickable as a whole, and 1 StatStrip on the Compliance hub where only the label text navigates. Area hubs: desk (7 StatTile), register (11 StatTile), compliance (1 StatTile with a link …

**You see** — An `ops_admin` on /admin learns that a bordered tile with an uppercase label and a number is a link and clicking anywhere on it navigates. The same person switching to /compliance sees tiles that look the same but only the small uppercase label navigates — clicking the number does nothing. On /desk and /register the identical tile is inert everywhere. Three hubs, three different click rules, no visual difference.

**Why wrong** — components/app/stat-tile.tsx:5-9 identifies a false affordance as "the clearest single usability defect the decoration introduced" and removed hover feedback from StatTile because it "appears inside a <Link> exactly zero times". The Admin hub then hand-rolled a tile that IS a link, so the reasoning no longer holds product-wide: the app now has two tiles that look alike and behave oppositely, and StatTile — correctly stripped of hover feedback — sits next to one that has it.

**Fix** — Give StatTile an optional `href` that wraps the label and the value block (but not the <Figure> chip) in one <Link>, and add the `pnl-int` hover only when `href` is set. Rebuild the Admin hub on StatTile/StatStrip so all seven area hubs use one component, and give the Provider hub the same treatment so it is not the one area with no overview at all.

### 102. 33 state chips print the raw database identifier twice (`posted · posted`), and the same enum has different glosses in the Desk and Market namespaces

🟠 MAJOR · CONFIRMED · `app/[locale]/(staff)/admin/instruments/page.tsx:41`

**Scope** — 260 StateChip call sites, not 264 (33/260 = 12.7%); duplicates also occur in desk (2) and market (2), not only admin/regulator/compliance

**You see** — An `ops_admin` on /admin/instruments reads `posted · posted`, `assignment · assignment`, `native · native` — four chips that say each machine identifier twice and explain nothing. A `desk_broker` looking at the same instrument on /desk/instruments reads `posted · posted` too (the desk gloss is literally the code). A buyer on /market reads `posted · posted asks`. Three surfaces, the same database value, one plain-English rendering between them.

**Why wrong** — components/figure/state-chip.tsx:1-4 states the contract: "Never a bare translated word for an enum: `consented · onaylandı`. The code is what the CSV, the API and the audit trail say; the gloss is what the reader understands." Passing the code as its own gloss produces neither — it is the code twice, at the cost of a second column of screen width. Two message namespaces defining the same enum guarantees they drift, and they already have.

**Fix** — Move every enum gloss into messages/{en,tr}/states.json (which already holds `listing`, `slice`, `quality`, `sourceKind`) as the single namespace, delete the `states` block from desk.json:44-51 and the duplicate enum blocks from market-common.json and provider.json, and have <StateChip> resolve its own gloss from `states.<enum>.<code>` given an `enum` prop — so a missing translation fails loudly instead of silently falling back to the code. Fix the 33 `gloss={code}` call sites in the same pass. Also remove the silent fallback at app/[locale]/(staff)/desk/consents/page.tsx:49 `x.has(...) ? …

### 103. Form fields have 58 distinct class strings and four competing idioms; the `field` constant is copy-pasted verbatim into seven Compliance files and the only <Field> component is locked to the auth area

🟠 MAJOR · OVERSTATED · `components/compliance/ladder-decision.tsx:13`

**Scope** — ~253 form controls not 237; shadcn contribution is 19 Input uses, not 36 across Input/Select/Textarea; ui/select.tsx unused entirely; 19 raw checkboxes not 22; <Field> is used by the Index area too

**You see** — A `compliance_officer` filling the decision form on /compliance/ladder types into a full-width 12px mono field; the same officer on /compliance/tm gets the same field; but a `desk_broker` on /desk/reference/fx gets a narrower 12px field with a different padding and a hover border, and an `owner` on /market/rfq/new gets a 13px shadcn Input at a different height. Field labels are grey on 24 forms and white on 5, with no rule behind which.

**Why wrong** — A form is where the user is most exposed: they need to know at a glance what is editable, what is required, and where one field ends. Four independent field definitions mean the target size, the focus ring and the label weight all change when you cross a menu, so the user re-learns "this is a text box" in every area. The seven identical `field` copies also guarantee the next correction lands in one file and misses six.

**Fix** — Promote components/auth/field.tsx's `<Field>` to components/app/field.tsx, have it render `<Label>` + `<Input>|<Select>|<Textarea>` from components/ui/, and replace all four idioms with it. Delete the seven `const field` declarations, `const input` in desk/admin-forms.tsx and the exported `inputClass` in register/form.tsx. Convert the 30 raw <select> to components/ui/select.tsx and the 22 raw checkboxes to components/ui/checkbox.tsx, which are already built and unused.

### 104. The label-over-value pattern has four components and sixteen ad-hoc grid definitions; the global `.kv` column rule is overridden at 15 of its 22 call sites

🟡 MINOR · OVERSTATED · `app/globals.css:356`

**Scope** — 24 .kv containers, 12 with an added grid (50%, not 15/22); the grid classes bypass rather than override .kv-r, and KV itself is copy-pasted into 4+ market page files

**You see** — An `owner` reading a commitment record on /register/commitments/{id} sees facts in a 180px-label two-column list; the same person reading a listing record on /market/listings/{id} sees the same kind of facts in a three-across grid; on /market/quotes it is four-across; on /admin/orgs/{id} it is a plain two-column grid with no label styling at all. The label column never lands in the same place twice, so the eye has to re-find it on every record page.

**Why wrong** — `.kv` exists precisely to fix the label column so a reader can scan down it. Overriding its `grid-template-columns` at two thirds of its call sites means the class now contributes only typography, and the alignment it was written to guarantee is decided per page. Four components doing the same job is how that happened.

**Fix** — Keep one component — promote components/index/key-value-list.tsx to components/app/key-value-list.tsx with a `cols?: 1|2|3` prop that sets the grid from tokens — export it from components/app/index.ts, and convert the 32 <dl> blocks plus `<Facts>` and report/document.tsx to it. Delete `.kv`/`.kv-r`/`.kv-k`/`.kv-v` from globals.css once nothing references them.

### 105. The ⌘K trigger, the language toggle and the default state chip still draw their border with `--color-line`, the 1.16:1 hairline that `--edge` was created to replace

🟡 MINOR · CONFIRMED · `components/figure/state-chip.tsx:17`

**Scope** — `--edge` is used 161 times in .tsx; `--color-line` survives at 20 sites in 9 files. Because `tone = 'mut'` is StateChip's default (state-chip.tsx:21), every one of the 264 <StateChip> instances that does not pass an explicit tone inherits the invisible border. The two most global chrome controls — the ⌘K trigger and the locale toggle, present on all 131 pages — are both on the old token.

**You see** — Every seat, on every page, sees a ⌘K button and a EN/TR toggle in the top bar whose outline is effectively invisible against the panel, so they read as floating text rather than controls; the ⌘K trigger is also 30px tall while `--ctl-h` is 36px and every other button is 32-36px. Neutral state chips (`expired`, `withdrawn`, the default for any chip without a tone) have no readable boundary, so the code and its gloss run together.

**Why wrong** — app/globals.css:112-118 records the measurement and the decision: "Measured, --color-line is a 1.16:1 hairline against --color-panel. That single number is why a panel read as a <fieldset> rather than an object" — and defines `--edge-soft/--edge/--edge-strong` to replace it. The migration reached 161 sites and stopped before the global chrome and the most-used chip, so the token whose whole purpose is being visible is missing from the controls that most need it. This is affordance, not palette: the border is what says "control".

**Fix** — Replace `var(--color-line)` with `var(--edge)` at the 20 remaining sites (state-chip.tsx:17, command-palette.tsx:40 and :43, locale-toggle.tsx:11, code-block.tsx:21, cite.tsx:11 and :23, figure.tsx:138 and :146, report/document.tsx:143-144, r/[id]/not-found.tsx:12, report/chart.tsx), set the ⌘K trigger to `h-[var(--ctl-h)]`, and add a lint rule banning `--color-line` in .tsx so it cannot come back.

### 106. Half the installed design system is dead: 14 of 27 components/ui primitives have zero product imports while the app hand-rolls the same controls, and the header action slot is named differently in every frame

🟡 MINOR · OVERSTATED · `components/ui/breadcrumb.tsx:6`

**Scope** — 73 .pnl panels not 217; 19 raw checkboxes not 22; 5 hand-rolled refusal boxes not 6; the market-vs-compliance Select contrast does not exist (shadcn Select is unused everywhere)

**You see** — Indirect but systematic: every hand-rolled substitute for an unused primitive is a place where focus rings, keyboard behaviour and disabled styling were re-decided. A `compliance_officer` tabbing through a decision form meets a native <select> with the browser's own focus treatment; on /market the same field is a shadcn Select with the app's ring. And because regulator-frame has no action slot at all, /regulator can never present a primary action in its header the way the other seven areas do.

**Why wrong** — An installed-but-unused primitive is worse than an absent one: it tells the next author the pattern is covered while the product ships a different, untested version of it. The `aside`/`actions` split is the authoring cause of the header-action inconsistency reported above — an author copying one frame's page cannot copy another's.

**Fix** — Delete the 14 unused files from components/ui/ (or adopt select.tsx and checkbox.tsx and convert the 52 raw controls — pick one, do not leave both). Rename `aside` to `actions` in desk-frame.tsx, admin-frame.tsx, provider-frame.tsx, compliance/frame.tsx and market-frame.tsx so all eight frames share one prop name, and add the slot to regulator-frame.tsx.


---

## Screen density & visual hierarchy

How much is on screen at once and whether anything leads.

*10 findings — 2 blocker, 6 major, 2 minor*

### 107. Every number carries up to 11 provenance facts under it; the Register hub renders 42 of them at once

🔴 BLOCKER · OVERSTATED · `components/figure/figure.tsx:117`

**Scope** — 108 real `<Figure>` component call sites across app/ and components/ (not 198). Register hub: 10 Figures / 42 facts — exact. /market/listings/[id]: up to 17 Figures (corridor-preview renders 10, not 9).

**You see** — A `finops` seat opening /register — the screen the code itself calls "the product's most important screen" — meets ten numbers, each followed by a 12px mono run like `DERIVED · 12 Sep 2026 09:00 UTC · ◐ derived · strand-v0.1 · method ↗`. That is 42 separate grey facts competing with the ten numbers they annotate, and the reader has to parse a glyph legend (● ◐ ○ ⊘) to know whether any of them is measured.

**Why wrong** — chipParts() can emit 7 items and the render body adds 4 more unconditionally/conditionally, so one number can carry 11 discrete facts plus a usdRef — n, pairs, timestamp, completeness, quality glyph + word, methodology version, DRAFT, FOUNDER INPUT, provenance tag, and the method link. None of it is ranked, none of it is collapsible, and all of it is at the same weight on every figure on every page. The minimum is 4 facts, so there is no such thing as a plain number anywhere in the product.

**Fix** — Cut the always-on chip to two facts — the quality glyph and the timestamp — and move n / pairs / completeness / methodologyVersion / provenanceTag / DRAFT behind one disclosure per figure (a `<details>` or a hover card on the glyph), not one row per figure. Keep `method ↗` only on `size="display"` figures; on the ~190 inline figures the same link repeats 10× per page to the same /method page.

**Closed 19 Sep 2026 — by moving the row, not by cutting it.** The fix above shipped on 18
Sep: `chipAlways()` held the quality glyph and the timestamp inline, `chipMore()` went
behind one `<details>` per figure. It helped, and this finding stayed true — a disclosure
summary under every number is a row, so the ~190 inline figures still carried furniture and
there was still no such thing as a plain number. On 19 Sep the row moved instead:
`<Figure>` defaults to `density="quiet"` (value, unit, optional delta, one 24×24 provenance
trigger) and ten of the eleven facts this finding counted — n, pairs, completeness, the
stamp, the quality glyph and word, the methodology version, DRAFT, the provenance tag and
the method link — render inside `<Provenance>`, a CSS-only popover that is clipped when
closed rather than hidden, so a screen reader is still told what a sighted reader now has
to ask for. The eleventh, `[FOUNDER INPUT]`, deliberately stayed on the face at every
density: it is not provenance, it is the statement that the number is not settled, and the
plan asked for a badge precisely because a tooltip is not a rendering (ADR-0003 footer). `chipAlways()` is deleted; `chipMore()` survives because the same ranking
orders the popover. `density="full"` keeps the old row for the one figure a detail page is
about and for the report and the PDF, which cannot be hovered. Nothing was dropped:
`assertObservation` is untouched and the data contract did not move by one field. See
`docs/adr/0005-provenance-density.md`.

### 108. The seller's listing board is 15 columns wide — ~2.0k px of declared width against 984px of content at 1280px — and horizontally scrolls even on a 1920px monitor

🔴 BLOCKER · CONFIRMED · `app/[locale]/(customer)/market/listings/page.tsx:109`

**Scope** — 41 column sets in the product. 7 exceed 8 columns; 14 exceed the 984px of content available at a 1280px viewport. The 15-column board declares 231ch of `<colgroup>` width (21+21+24+13+10+13+13+17+15+22+17+17+9+11+8) plus 15 × 28px of cell padding.

**You see** — A `signing_officer` opening /market/listings sees roughly the first seven of fifteen columns. To read `consent`, `attestation`, `priceMode`, `currency`, `daysInState` or the `open` link they must drag a horizontal scrollbar sideways through more than a full screen width — and that is still true on a 1920px display, where the content area is 1624px.

**Why wrong** — Available content width is viewport − 232px rail (--rail, globals.css:107) − 2×32px gutter. At 1280px that is 984px; the table's intrinsic width is ≳1,600px of columns plus 420px of padding. `width="wide"` (listings/page.tsx:81) raises the cap to 1720px but cannot create pixels that are not there. The table carries eleven status/enum columns (state, slice, corridor, screen, consent, strength, mode, currency…) that are attributes of one listing, not comparanda across listings — they belong on the detail page, which already renders every one of them (listings/[id]/page.tsx:181-196).

**Fix** — Cut the board to the six columns a seller scans across listings — state, instrument, units, expires, days-in-state, open — and move consent/screen/attestation/priceMode/currency/corridor/transferBy/slice to the detail page that already shows them. Apply the same rule to the four 10–11 column Register tables.

### 109. There is no primary action anywhere: 66 form submits in desk/compliance/provider/admin/market are the same rank-less accent outline, and the product's only solid button is on the empty state

🟠 MAJOR · OVERSTATED · `components/app/empty-state.tsx:23`

**Scope** — 74 accent-outline SubmitButtons (not 66): 30 desk + 29 compliance + 6 provider + 9 admin = 74; the finding's own sub-counts sum to 74, so 66 is an arithmetic slip. Zero in market. Five identical definitions, not four. And the 'only solid button' claim is false — 30+ solid accent buttons exist via shadcn `bg-primary`.

**You see** — A `head_compliance` seat on the appeals screen sees "Uphold" and "Overturn" — opposite regulatory decisions, one of which issues a fee credit — drawn as two identical 12px uppercase mono accent-outlined chips side by side. On /market a `buyer_officer` sees "New listing" drawn exactly like the "view all" chips beside it. The only filled, solid, 14px sentence-case button in the entire product appears on EmptyState — the screen where there is, by definition, nothing to do.

**Why wrong** — Accent-outline + 12px uppercase mono is the single recipe for submit, primary link, secondary link and destructive action in five of the eight areas. `ActionButton` (components/register/action-button.tsx:22) has a `variant` ladder and defaults to `'outline'`; the four `SubmitButton` copies have no variant at all. So the interface has no way to say "this is the thing to do", and it spends its one heavyweight treatment on the screen with no content. Two incompatible action vocabularies also split by area, so a user moving from /register to /desk loses the rank cues they had just learned.

**Fix** — Delete the four hand-rolled `SubmitButton` copies and route all 66 sites through the shadcn `Button` ladder already used by auth/register/index: `variant="default"` (filled) for the one primary action per form, `outline` for secondary, `destructive` for uphold/overturn/revoke/halt. Demote EmptyState's action to `variant="outline"` so the solid weight is not spent on an empty screen. **SUPERSEDED 24 Sep 2026:** the confirming submit is `default` (debt #41) — an action that destroys goes through `<ConfirmSubmit>`, whose red lives in the trigger, the mark and the words; house code never renders the stock `destructive` variant.

### 110. DataTable's pagination and row-count footer are dead in production: 1 of 42 call sites passes `pagination`, and that one is the dev component gallery

🟠 MAJOR · CONFIRMED · `components/app/data-table.tsx:238`

**Scope** — 42 table call sites across app/ and components/ (`<DataTable>` 40 sites in 19 files, plus DeskTable/IndexTable/SellerTable wrappers). Exactly 1 passes `pagination=`, in app/[locale]/dev/components/table-demo.tsx. 20 `<Toolbar>` instances exist and not one contains a search input, a column chooser or a density control — only filter chips and a static label.

**You see** — A seller on /market/listings with 400 listings gets all 400 rows in one 15-column table, with no page control, no "400 rows" readout, and no search box. On /market the same seller sees exactly 8 listings with nothing on screen saying that 392 were dropped — the `.slice(0, 8)` is silent, and the "view all" link leads to the unpaginated board.

**Why wrong** — The component implements the whole affordance — a `Pagination` type, a `pages` computation, prev/next buttons, and the `rowsShown` ("{shown} of {total} rows") and `page` ("Page {page} of {pages}") strings — and gates all of it behind `{pagination && ...}`. Since no production page passes the prop, no table in the product ever tells the reader how much data exists. `Toolbar`'s own header comment promises "search, filter a range or choose columns"; none of the 20 instances has any of those.

**Fix** — Pass `pagination` (server-side, 25/page) on every table with an unbounded row source, starting with market/listings, register/commitments, register/sources, register/audit and the desk boards. Where a hub deliberately truncates, replace the silent `.slice(0, N)` with the footer's own "{shown} of {total}" line so the truncation is visible.

### 111. `size="display"` — the only figure-weight lever — is used on 6 of 131 pages, so 6 of the 8 area hubs render every number at the same size

🟠 MAJOR · CONFIRMED · `components/figure/figure.tsx:98`

**Scope** — 9 `size="display"` occurrences product-wide; 2 are in the dev gallery and 1 in components/report/document.tsx (the PDF), leaving 6 of 131 pages with a lead figure. 11 pages render 3 or more `<Figure>`s. 110 `<StatTile>` call sites, all equal weight. The hubs without one: /market, /compliance, /index, /provider, /admin, /regulator.

**You see** — A `compliance` seat landing on /compliance sees four identically-sized queue counts in a `StatStrip cols={4}` and nothing tells them which queue is the one to open. On /market, five funnel counts (attested · matched · consented · executed · printed) are drawn at the same `clamp(20px,2.4vw,30px)` in five identical tiles. On /index the first screen is three StateChips and no number at all.

**Why wrong** — `<Figure>` has exactly two sizes — `display` at clamp(34px,5vw,64px) and `inline` at clamp(20px,2.4vw,30px) — and `inline` is the default. Six of the eight hubs never pass `display`, and StatTile draws every tile identically (stat-tile.tsx:46, one border, one padding, no rank prop). The register and desk hubs prove the pattern works: each has one display-size lead followed by ruled strips. The other six never adopted it, so on those screens the answer to "where do I look first" is "nowhere".

**Fix** — Give every hub one `size="display"` lead figure answering that seat's single question (oldest breached SLA for /compliance, listings awaiting action for /market, open halts for /index) inside its own `<Panel>`, and demote the rest of the hub to the ruled `StatStrip` the register hub already uses under its lead.

### 112. /market/listings/[id] renders ~140 distinct elements across ~30 bounded regions — 4.5× the 131-page median of 31

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/market/listings/[id]/page.tsx:178`

**Scope** — 3 bordered transfer regions, not 15. Line anchors off by 1-7. The census figures (140 elements, median 31, 4.5×) are not reproducible from the stated method.

**You see** — A `signing_officer` opening one listing gets, in a single scroll: a 17-row key/value record, a lifecycle timeline with six running clocks, a corridor block with nine price figures plus a six-row reference-basis list, a 9-row match record, a consent panel, an execution checklist, a settlement summary, an exits panel and an ask form — roughly 30 separately-bordered regions with no table of contents, no collapsing and no ordering by what the seat can actually act on.

**Why wrong** — The page composes eight independent widget families onto one route and gives each the same `<Panel>`/`<Section>` frame, so nothing is subordinate to anything else. Only two of those regions (the exits panel and the ask form) contain an action; the other ~28 are read-only record. The 17-row `<dl>` at `md:grid-cols-3` alone is 17 label/value pairs before the reader reaches the lifecycle.

**Fix** — Split the route: keep record + lifecycle + exits on /market/listings/[id], and move the corridor block, the consent/execution/settlement trio and the evidence pack to sub-tabs on the same route using the `tabs` slot `PageHeader` already exposes (components/app/page-header.tsx:23,71,78). Collapse the 17-row record to the six fields that change (state, units available, expires, transferBy, consent, screen) with the rest behind "All fields".

### 113. The accent colour means "interactive" everywhere except on 130 static field labels, 55 of them on one page

🟠 MAJOR · OVERSTATED · `app/globals.css:358`

**Scope** — 132 product-wide (60 literal `kv-k` + 72 `<KV>`), not 130. On /market/listings/[id]: 51 accent labels (26 `<KV>` + 25 `kv-k` in children), not 55.

**You see** — On the listing detail page a seller sees fifty-five amber-accent uppercase words — INSTRUMENT, UNITS, STRUCTURE, PRICE MODE, CONSENT… — none of which is clickable, sitting beside genuinely clickable accent items (the evidence link, the match link, every `method ↗`). Accent stops predicting clickability, so the reader either clicks dead labels or stops trusting the colour and misses the real links.

**Why wrong** — globals.css assigns accent four meanings that must not collide: the default link colour (`a { color: var(--color-accent) }`, :230), the focus ring (:242), the active nav rail (shell.tsx:124,171) and the action outline. `.kv-k` then spends the same hue on a `<dt>`, which is never interactive. The figure rail (`.brackets::before`, :285) adds a third non-interactive accent mark under every number. A colour that marks both the thing you click and the label of the thing you cannot click carries no information.

**Fix** — Change `.kv-k` to `color: var(--color-mut)`; the mono/uppercase/600 treatment already distinguishes a key from its value without the hue. Reserve accent for: links, focus, the active nav rail, and the one primary action per screen.

### 114. Half the top bar is theme and language, and the shell's documented sign-out slot is passed by 0 of 21 call sites

🟠 MAJOR · CONFIRMED · `components/app/shell.tsx:142`

**Scope** — SignOutButton has 2 call sites, not 1: settings/security/page.tsx:74 and (auth)/waitlist/page.tsx:57.

**You see** — On all 131 pages a user's persistent top bar devotes five of its ten controls to LIGHT|DARK|SYSTEM and EN|TR, and offers no way to sign out or reach their account — the only SignOutButton in the product lives on /settings/security, which appears in no area's sidebar. The register sidebar's governance group offers Billing and Payout but not Security.

**Why wrong** — Shell declares `aside` with the comment "Header slot after the org switcher: sign-out, impersonation notice" and `userActions` as "Sidebar slot under the signed-in block", renders both (:142, :187) — and no frame ever fills them. Meanwhile two set-once preferences occupy permanent, equal-rank real estate beside the area switcher. The settings page even records the workaround in a comment, treating the slot as missing when it exists.

**Fix** — Collapse theme and locale into one account menu behind the signed-in name, and wire `userActions` in every area frame with sign-out plus a link to /settings/security. That returns three of the ten header slots and gives the seat an obvious home for "who am I / get me out".

### 115. Area sidebars render 16, 15 and 14 flat links at once with no grouping priority and no collapse

🟡 MINOR · CONFIRMED · `components/app/shell.tsx:160`

**Scope** — Sidebar item counts by area: register 16, desk 15, compliance 14, market 11, index 11, admin 9, provider 4, regulator 1. Every one is rendered expanded on every page of that area; there is no collapse state, no "recent", no priority order. In a non-production build shell-data.ts appends a 17th item.

**You see** — A `finance` seat on /register faces a 17-link rail (Overview, Timeline, Alerts, Reports, Position, Consumption, Stranding, Price, Lease, Commitments, Sources, CSV, Attribution, Audit, Billing, Payout, + Dev components) with four uppercase group headings and nothing marking which two or three they actually use. The only differentiator is the accent rail on the current item.

**Why wrong** — `nav.map` renders every group and `g.items.map` every item unconditionally — the `<aside>` has `overflow-y-auto` precisely because the list can outrun the viewport. Four groups of four is a filing cabinet, not a workflow: nothing says Overview→Commitments→Sources is the path and Attribution/Audit/CSV are occasional. Combined with the confirmed unfiltered `permissions` field, several of those 16 links are also ones the seat cannot use.

**Fix** — Show the first group expanded and collapse the rest behind their headings (persisting the open state per area), and drop items the session lacks the permission for once `NavItem.permissions` is actually read. A sidebar of 4–6 visible links is what makes the area legible.

### 116. Two 8–10 column tables declare no column widths at all, against DataTable's own documented rule, so one long cell reflows every column

🟡 MINOR · CONFIRMED · `components/transfers/settlements-table.tsx:46`

**Scope** — Three zero-width column sets in two files, not two: settlements-table.tsx:46 (10 cols), settlements-table.tsx:110 JournalTable (5 cols), invoices-table.tsx:41 (8 cols). My census finds ~36 column sets total, not 41, so '39 give every column a width' should read ~33.

**You see** — On the settlements table, one long instrument name or a payout amount that gains a digit re-measures all ten columns, so the row rhythm changes as data changes and a reader comparing two rows loses the alignment they were reading down.

**Why wrong** — DataTable's `width` prop exists specifically to stop this, and its doc comment says so. Without it the `<colgroup>` emits `<col>` with `style={undefined}` and the browser falls back to auto table layout, where content width determines column width. These are money columns with `align: 'right'` — the exact case where column stability matters most.

**Fix** — Add a `width` to all 18 columns in the two files, matching the ch-based scale the other 39 column sets use (e.g. `'20ch'` for instrument, `'14ch'` for the money columns, `'13ch'` for stamps).


---

## Mobile & responsive

Structural failures below 768px.

*10 findings — 3 blocker, 4 major, 3 minor*

### 117. The app header overflows every phone by ~217px, so all 131 pages scroll sideways and the theme switch falls off the sticky bar

🔴 BLOCKER · OVERSTATED · `components/app/shell.tsx:103`

**Scope** — ~121 pages, not 131

**You see** — Any seat on any page on an iPhone (375px): the sticky top bar runs off the right edge — the LIGHT|DARK|SYSTEM switch is cut off or entirely off-screen — and the whole document gains a horizontal scrollbar, so every page can be dragged sideways into empty space.

**Why wrong** — The header is `flex ... gap-3` with no `flex-wrap`, no `min-w-0`, no truncation, and no collapse-into-a-menu. Its right cluster renders three full-width text controls that are never hidden or shortened below `md`. The ⌘K trigger prints the entire string "Command palette" as visible text (its `aria-label` already says the same thing) plus a `⌘K` kbd advertising a keyboard shortcut a phone cannot produce — its listener is `e.metaKey || e.ctrlKey` on a document keydown. The theme switch spells all three words. The author clearly knew the row was over-full: the org switcher, and only the org switcher, is wrapped in `hidden sm:block`. That one exception is the proof that the rest was never …

**Fix** — Below `md`, collapse the right cluster to one overflow button. Move the theme switch, the locale toggle and the org switcher into that menu (or into the MobileNav drawer, which already exists and has room). Make the ⌘K trigger icon-only below `md` — drop the visible "Command palette" text and the `⌘K` kbd, keeping the `aria-label`. Add `min-w-0` to the wordmark's parent and `truncate` to the wordmark so the bar can never exceed the viewport.

### 118. Two nested overflow containers: the scroll region announced as "Table, scrollable" is not the one that scrolls, and every scrollHeight table loses its sticky column headers

🔴 BLOCKER · OVERSTATED · `components/app/data-table.tsx:156`

**Scope** — 40 `<DataTable` JSX sites (not 44), of which 12 are inside wrapper components (not 8) and 6 are direct page call sites; 67 pages render a table (not 62); 6 render sites actually supply a scrollHeight value, not 9

**You see** — A compliance seat opens /register/audit on a laptop or a phone, scrolls the 70vh table, and the column headers scroll away at the first row — after that every cell is an unlabelled string. A keyboard user Tabs onto the region the screen reader calls "Table, scrollable" on the 15-column /market/listings board and the arrow keys do nothing, because that element has no overflow to scroll.

**Why wrong** — DataTable wraps the table in its own focusable, labelled scroll region — then `<Table>` from the shadcn primitive inserts a SECOND `overflow-x-auto` div inside it. Measured at 375px on the real 15-column listing board: inner div scrollWidth 1951 / clientWidth 371 (it scrolls), outer div scrollWidth 375 / clientWidth 371 (it does not). Because the inner div sets `overflow-x: auto`, its `overflow-y` computes to `auto` too, making it the nearest scrollport — so `.dt thead th { position: sticky; top: 0 }` sticks to a box that never scrolls vertically. Measured: setting the outer region's scrollTop to 400 moved the `<th>` to −396px relative to the region top. The unfocusable inner div is also …

**Fix** — Stop using the shadcn `<Table>` wrapper inside DataTable — render a bare `<table className="dt">` into DataTable's own region div (or strip the wrapper div from components/ui/table.tsx, which exists only to add the overflow DataTable already provides). One scroll container, focusable and labelled, carrying both axes; the sticky head and the frozen `.stick` column then resolve against it.

### 119. The deal board renders 9 lanes at 34px each on a phone and overflows the page with no scroll container

🔴 BLOCKER · OVERSTATED · `components/app/kanban.tsx:105`

**Scope** — 8 lanes, not 9; ~29px per lane on the real page (gap-4), not 34.55px

**You see** — A `desk` seat opens /desk/deals on a phone. Nine vertical stripes about a thumbnail wide, each showing a clipped fragment of a column heading and a card, spilling past the right edge of a page that the `width="full"` shell has already stretched to the viewport. The only touch-operable way to advance a deal is a ← / → button about 16px wide.

**Why wrong** — The grid has no breakpoint and no overflow container: `grid w-full auto-cols-fr grid-flow-col gap-2` produces N equal columns at every viewport, and because grid items default to `min-width: auto` the track refuses to shrink below min-content and pushes the whole board out of the page instead. Nothing stacks, nothing scrolls, nothing collapses to one lane. The keyboard move buttons — added, per the file header, because "drag-and-drop alone is not accessible" — are `px-1` around a 12px glyph, far under the 24×24 minimum the codebase itself cites at globals.css:128-130 ("WCAG 2.2 SC 2.5.8 asks 24×24 CSS px"), and they are the *primary* control on touch since a dnd-kit drag competes with page …

**Fix** — Below `md`, render one lane at a time with a stage selector (the stage list is already ordered), or wrap the grid in `overflow-x-auto` with `grid-flow-col auto-cols-[minmax(240px,1fr)]` so lanes keep a readable minimum and the board pans instead of crushing. Give the move buttons a 44px hit area (`min-h-[44px] min-w-[44px]` or a padded pseudo-element) so the keyboard fallback is also the touch affordance.

### 120. On a phone a user cannot see or change which organisation they are acting as, nor what role they hold — the drawer carries neither

🟠 MAJOR · OVERSTATED · `components/app/shell.tsx:107`

**Scope** — ~121 pages; org name hidden below sm (640px), role hidden below md (768px); no seeded user holds two memberships, so the 'cannot switch' half is unreachable

**You see** — A `finops` user who belongs to both Northwind and Anadolu Enerji opens /register/position on their phone. Every figure on the page is scoped to one of those two tenants and there is nothing anywhere on screen saying which — no org name in the header, none in the hamburger drawer — and no control to switch. They are reading one company's financial position with no way to know it is not the other's.

**Why wrong** — `<Shell>` passes MobileNav only `areas`, `nav` and two label strings. `org`, `orgs`, `activeOrgId` and `user` stop at the desktop chrome. ADR-08 (quoted in org-switcher.tsx:2-4) states the active org lives in the session and "this control is the only way to change it" — so hiding the control below `sm` removes the only way to change tenant on a phone, silently. The same drawer also omits the `signedInAs` / role readout, so a user cannot tell whether they are the seat that may act. On top of that, `userActions` — documented at shell.tsx:91 as the "Sidebar slot under the signed-in block" and intended for sign-out — has zero callers anywhere in the repo; settings/security/page.tsx:71 admits it …

**Fix** — Give MobileNav the `org`, `orgs`, `activeOrgId` and `user` props and render them at the top of the drawer: org name (a real switcher when `orgs.length > 1`), then name + role, then sign-out. Remove `hidden sm:block` from shell.tsx:134 once the drawer carries it, or keep the header readout as a truncated org-name chip so the tenant is never invisible. Either wire `userActions` to a SignOutButton or delete the dead prop.

### 121. All four chart components lock a 640-unit viewBox and put their type inside it, so axis labels render at ~6px on a phone

🟠 MAJOR · OVERSTATED · `components/charts/line-chart.tsx:78`

**Scope** — 3 of the 4 files are where claimed; corridor is components/app/corridor.tsx:55, not components/charts/corridor.tsx:50 (that file does not exist). 6 direct production render sites, not ~10

**You see** — An `owner` seat opens /register/stranding or /register/price on a phone and the chart's axis numbers — the money — are roughly 6 CSS pixels tall. The picture is there; the figures on it cannot be read. On /register/stranding the <Band> is worse: its 140-unit left gutter eats 82px of a 375px screen before the band starts.

**Why wrong** — `width="100%"` on a fixed `viewBox` scales the whole coordinate system, and the font-size is set in that coordinate system (`className="... text-[10.5px]"` on the `<svg>`), so text shrinks with the drawing instead of staying legible. The code already knows this trap and defends against it for strokes — line-chart.tsx:95 uses `vectorEffect="non-scaling-stroke"` — but nothing protects the text or the r=2 markers. No caller ever passes a narrower `width`, and there is no breakpoint or container query anywhere near these files.

**Fix** — Render the labels outside the scaled coordinate system, or scale the type to the render width. The minimal fix: give each chart a mobile `width` (e.g. 360) and a proportionally smaller `pad.l`, chosen from a container query or a `useMediaQuery`-free CSS custom property, so the viewBox matches the box it renders into 1:1. For <Band>, drop the 140-unit name gutter below `md` and put the row name above its bar.

### 122. There is no mobile rendering for tables at all — the widest boards need 5–7 screen-widths of sideways panning and no stacked alternative exists anywhere

🟠 MAJOR · OVERSTATED · `app/[locale]/(customer)/register/sources/page.tsx:130`

**Scope** — 2 tables genuinely exceed ~1400px (market/listings 15 cols/231ch, register/sources' first table 11 cols/196ch) plus market/browse at ~1.5k; register/price and compliance/reverification are wrong — the auditor summed columns across separate tables on one page

**You see** — An `engineer` seat opens /register/sources on a phone: a 371px window onto a 2770px table. The first column is frozen, so roughly 7 full swipes are needed to reach the last column, and there is no indication more columns exist. The buyer-facing /market/browse — the surface most likely to be opened on a phone — is the same, 4 screens wide.

**Why wrong** — DataTable has exactly one rendering: a `<table>` with `white-space: nowrap` on every cell, panned horizontally. There is no breakpoint that reduces the column set, no priority ordering, no row-expands-to-detail, no definition-list fallback. The `width="wide"` prop exists specifically to widen these boards past the 1240px document measure ("a 27\" screen" per globals.css:110), and nothing in the `MEASURE` map or in any caller does the inverse at the small end. 106 of 131 page files contain no `sm:`/`md:`/`lg:` utility at all.

**Fix** — Add a `priority` flag to `Column<T>` and, below `md`, render only the priority columns plus a per-row disclosure that expands the rest as a `.kv` definition list (the `.kv-r` rule at globals.css:360 already collapses to one column under 720px, so the pattern exists). Failing that, at minimum add a persistent "N more columns →" affordance so the hidden width is discoverable.

### 123. Nothing in the test matrix ever runs at phone width, and the accessibility sweep skips every wide table and the kanban

🟠 MAJOR · OVERSTATED · `playwright.config.ts:57`

**Scope** — a11y sweep walks 26 pages, not ~22, and /desk/deals IS in it; only /market/listings, /register/sources and /register/price are absent

**You see** — Nothing directly — but this is why every finding above shipped. The suite is green while the header overflows 217px on a phone, the deal board spills off the page, and the table scroll regions fail axe's `scrollable-region-focusable`.

**Why wrong** — The a11y project asserts "Zero `serious` and zero `critical` violations" with axe, and a nested unfocusable `overflow-x-auto` div is precisely a serious `scrollable-region-focusable` failure — the repo already documents that rule at tests/unit/report/a11y.test.ts:4. It is never caught because (a) the pages carrying the widest tables are not in the PAGES list and (b) at 1280px the narrower boards do not overflow. The mobile nav was added deliberately (mobile-nav.tsx:2-10 recounts that the phone had no navigation at all) and yet no test was added to hold it.

**Fix** — Add a fourth Playwright project `{ name: 'mobile', use: { ...devices['Pixel 7'] } }` running the smoke sweep plus the a11y spec, and add one assertion that generalises the whole class: for every page in e2e/routes.ts, `document.documentElement.scrollWidth <= clientWidth` at 375px. Extend the a11y PAGES list to include the four widest boards and /desk/deals.

### 124. The chart readout is pointer-hover only, so on touch every chart reverts to the "picture" its own docstring says it exists to prevent

🟡 MINOR · OVERSTATED · `components/charts/crosshair.tsx:68`

**Scope** — 2 production charts carry the overlay (register/consumption:125, index/series/[id]:183) + 1 dev demo — not 'all 4 chart components'

**You see** — A buyer taps a point on the price series at /index/series/[id] on a phone. Nothing appears — no crosshair, no value chip — and because the overlay sits on top of the markers, the `<title>` fallback on each point is unreachable too. The chart offers no way at all to read a number off it on a touch device.

**Why wrong** — The only value-revealing interactions are `onPointerMove` (a tap fires down/up with no move, so `nearest()` never runs), `onFocus`/`onBlur`, and ArrowLeft/ArrowRight — hover and keyboard, both absent on a phone. `touch-action` is not set, so a finger drag over the chart scrolls the page and cancels the pointer stream instead of tracking. The overlay is `absolute inset-0` with no `pointer-events-none`, so it also blocks the `<circle><title>` tooltips underneath. The file's header states the purpose plainly — "A chart you cannot interrogate is a picture" — which is exactly what a phone gets.

**Fix** — Add `onPointerDown` (so a tap selects the nearest readout and it persists until the next tap elsewhere) and `style={{ touchAction: 'pan-y' }}` so a horizontal drag scrubs while a vertical drag still scrolls the page. Below `md`, where the crosshair chip is wider than the plot, render the series values as a plain list under the chart instead of only in the floating chip.

### 125. The mobile drawer is the only navigation on a phone and it reproduces the sidebar's unfiltered item list verbatim, with no search and no grouping affordance

🟡 MINOR · CONFIRMED · `components/app/mobile-nav.tsx:68`

**Scope** — ~121 Shell pages rather than 131; and the desktop sidebar has the identical unfiltered list, so this is a shared defect rather than a mobile-only one

**You see** — An `ops_admin` on a phone taps the hamburger on /admin and gets a flat scrolling list of three area links followed by every item in every group of the admin registry, including the dev group in non-production — one undifferentiated column, with no way to filter it and no indication which items their seat can actually act on.

**Why wrong** — The drawer inherits whatever Shell hands it, so any nav item that should have been permission-filtered is not merely present in a sidebar the user can ignore — it is in the one and only navigation surface a phone has, competing for the same 280px. Unlike the desktop layout there is no secondary path (no persistent area tabs, no visible rail) to relieve it, and the ⌘K palette, which is the escape hatch on desktop, is a keyboard shortcut plus a button that opens a type-to-filter dialog on a device with no physical keyboard.

**Fix** — Filter `nav` and `areas` by permission once in `authedShellData` so both the rail and the drawer inherit an honest list (this also fixes the sidebar and the palette). Then give the drawer a search input at the top — it is the phone's only wayfinding surface and a 280px flat list of 15+ routes is not navigable.

### 126. PageTabs declares two contradictory overflow strategies, so the tab strip wraps and the active-tab underline stops meeting the header rule

🟡 MINOR · CONFIRMED · `components/app/page-header.tsx:80`

**Scope** — Wraps in English only; the Turkish labels (Kuruluş/Üyeler/Roller/Güvenlik) fit

**You see** — A customer `admin` opens /settings/org on a phone and the four settings tabs break onto two rows; the accent underline under the active tab sits on the rule only if that tab happens to land in the last row, otherwise it floats mid-header with a stray border-bottom under the first row.

**Why wrong** — `flex-wrap` and `overflow-x-auto` are mutually exclusive answers to the same question. `flex-wrap` wins — the container never overflows, so `overflow-x-auto` is dead code and the `whitespace-nowrap` on each tab (which only makes sense if the strip was meant to scroll) achieves nothing. The `-mb-px` on both the nav and each link exists to seat the tab border exactly on the header's `border-b`; that alignment is defined for a single row and is wrong for every row above the last.

**Fix** — Pick one. Drop `flex-wrap` and keep `overflow-x-auto` (plus `-mx-[var(--gutter)] px-[var(--gutter)]` so the strip can scroll edge to edge on a phone) — that is the behaviour `whitespace-nowrap` and `-mb-px` were both written for.


---

## Turkish & locale correctness

Half the users read Turkish.

*9 findings — 0 blocker, 5 major, 4 minor*

### 127. Turkish dotless ı is deleted by the payout name-match fold, so legitimate Turkish companies are refused and get a false money-laundering alert

🟠 MAJOR · OVERSTATED · `lib/actions/register/payout.ts:23`

**Scope** — Real on BOTH gates (lib/actions/register/payout.ts:23 `fold`, lib/actions/onboarding/payout.ts:38 `normalise`) — I measured 5/5 ı-names MISMATCH on both folds, and MATCH on the ASCII control AND on a non-ı Turkish control. But: (a) the page is /[locale]/settings/payout, NOT /register/settings — no register/settings route exists; (b) both forms PREFILL the holder field with the stored display_name …

**You see** — A Turkish tenant on /tr/register/settings whose company is "Işık Teknoloji A.Ş." types the holder name exactly as the bank prints it ("IŞIK TEKNOLOJİ A.Ş.") and is refused with payout_name_mismatch; the same request silently writes a compliance.tm_alert rule TM4 "payout_change_name_or_jurisdiction_mismatch" against their organisation. An English tenant ("Acme Inc" vs "ACME INC") passes.

**Why wrong** — fold() lowercases, NFD-normalises, strips combining marks, then strips everything outside [a-z0-9]. ğ/ş/ç/ö/ü/İ all decompose to ASCII and survive, but U+0131 (ı) has NO canonical decomposition, so it passes NFD intact and is then DELETED by the [^a-z0-9] filter. Meanwhile JS toLowerCase() is locale-invariant: "I" lowercases to "i", not "ı". So the same name written in caps and in title case fold to different strings — the function is case-insensitive for ASCII and case-SENSITIVE for Turkish, which is the exact opposite of its purpose. Verified by execution: "Işık Teknoloji A.Ş." -> "iskteknoloji" but "IŞIK TEKNOLOJİ A.Ş." -> "isikteknoloji"; "Sabancı Holding" -> "sabanc" but "SABANCI …

**Fix** — Extract ONE shared fold into lib/fmt (or domain/) used by both actions, and make it Turkish-safe: replace .toLowerCase() with .toLocaleLowerCase('tr'), and before the ASCII filter map the Turkish-only letters explicitly (ı->i, i->i, İ->i, ş->s, ğ->g, ç->c, ö->o, ü->u) instead of relying on NFD. Widen the final filter or do the suffix strip on the pre-filter string. Add a unit test with the pairs that fail today (Işık/IŞIK, Sabancı/SABANCI, Yılmaz/YILMAZ) asserting MATCH, and delete the unreachable a\.?ş\.? alternative.

### 128. 50 Figure call sites emit a locale-less /method link, throwing Turkish readers onto the English method page

🟠 MAJOR · CONFIRMED · `components/figure/figure.tsx:71`

**Scope** — 50 of 108 real <Figure> JSX sites, across 18 files; worst offenders market/listings/new (8), corridor-preview (8), compliance/concentration (5), regulator (5), market/listings/[id] (4), market/quotes (4)

**You see** — A Turkish user on /tr/regulator or /tr/market/quotes clicks the "yöntem ↗" link under any figure and lands on /en/method — the whole methodology page, the thing that explains how the number was computed, in English.

**Why wrong** — The methodHref prop defaults to the bare string '/method'. There is no app/method route — only app/[locale]/method — so /method is not a page at all; proxy.ts's matcher '/((?!api|_next|_vercel|r/|.*\..*).*)' catches it and next-intl (localePrefix: 'always', localeDetection: false, defaultLocale: 'en') redirects it to /en/method. The 58 sites that DO pass methodHref build it correctly (`/${locale}${routes.method}`), which proves the default is the bug, not the pattern. A default that silently resolves to the wrong language is worse than no default: the 50 omissions are invisible at the call site.

**Fix** — Delete the default. Make methodHref a REQUIRED prop on Figure so every call site must supply the locale-prefixed path; TypeScript then surfaces all 50 omissions at build time. Fix them by threading the page's locale (the register pages already expose page.methodHref via components/register/frame.tsx:68 — reuse that shape for market, compliance, regulator, provider and index).

### 129. Every date and timestamp in the Turkish UI renders an English month abbreviation

🟠 MAJOR · OVERSTATED · `lib/fmt/fmt-v0.ts:31`

**Scope** — Headline and the two dominant counts are exact: 202 <Stamp> sites (components/figure/stamp.tsx calls fmt-v0 date/dateOnly/stamp with no locale) and all 108 <Figure> sites via chipParts. The third number is inflated ~2x: not '99 direct calls across 17 modules' but 51 calls across 16 modules that actually import from '@/lib/fmt/fmt-v0'. A naive grep gives 91 across 31 files, but ~40 of those are drizzle `date(` column …

**You see** — A Turkish user on /tr/register sees the observation stamp under every figure as "26 Aug 2026 14:00 UTC" and every date column as "26 Aug 2026". "Aug" is not a Turkish word; the Turkish abbreviation is "Ağu". The same English months reach Turkish-language alert emails and the Turkish PDF/HTML report.

**Why wrong** — MONTHS is a hardcoded English array and date()/dateOnly() index it directly, with no locale parameter anywhere in the call chain. The module's own rationale comment justifies the FORMAT choice ("`26 Aug 2026`, unambiguous across US and EU readers. Never 08/26/26") — that argument is about digit ambiguity and is satisfied equally by "26 Ağu 2026"; it does not justify the LANGUAGE. This is distinct from the deliberate en-US number grouping (LOCALE = 'en-US', enforced by ESLint and a golden test under LC_ALL=tr_TR), which is a documented ADR-06 tradeoff and which I am not reporting. Confirmed there is no Turkish month vocabulary anywhere: grep for Ocak|Şubat|Ağustos|Ağu|Eylül across all 22 …

**Fix** — Add a months array per locale (keep them in messages as common.months, 12 keys each: Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara) and give date/dateOnly/stamp an explicit lang: 'en' | 'tr' parameter — explicit, never ambient, so the golden test stays byte-stable. Thread it from the page locale for <Stamp> and from report_run.report_lang for the report, exactly as reportT already does. Digit grouping and the UTC suffix stay untouched.

### 130. The desk admin forms hardcode 32 English placeholders and 12 English dropdown options, while the same pages translate everything else

🟠 MAJOR · CONFIRMED · `components/desk/admin-forms.tsx:22`

**Scope** — 32 literal placeholder= strings and 12 literal <option> labels in one file (which is 32 of the 35 literal placeholders in the entire app), rendered by 7 desk pages: providers/[p], instruments, renewals, authorities, reference/instrument-rates, reference/fx, reference/price-points. The file contains zero useTranslations/getTranslations calls.

**You see** — A Turkish desk operator on /tr/desk/authorities sees a table whose headers read "sağlayıcı / enstrüman / isim / rol" sitting directly above the New-authority form whose input boxes read "provider", "instrument (optional)", "name", "role", "email", and whose dropdown offers "channel independent" / "channel not yet verified". Same screen, same words, two languages.

**Why wrong** — The component takes a `labels` prop and correctly uses it for the submit button and refusal copy, so the translation channel already exists and is plumbed in — the field placeholders and <option> children were simply never routed through it. The proof that this is an oversight and not a domain-term decision is that the exact Turkish words already exist in messages/tr/desk.json and are used by the very same page for its column headers: authorities.provider = "sağlayıcı", authorities.instrument = "enstrüman", authorities.person = "isim", authorities.role = "rol". The build-time parity gate cannot catch this because the strings are not keys at all.

**Fix** — Extend the existing `labels` prop of each form with its field and option strings and read them from desk.json on the 7 calling pages, reusing the keys the column headers already use (t('authorities.provider') etc.) rather than adding duplicates. Then add a lint rule banning literal placeholder="…" and literal text children of <option> in components/ and app/, so the copy gate catches the next one.

### 131. 17 Figure sites fall back to hardcoded English provenance chips although the Turkish translations exist and are unused

🟠 MAJOR · CONFIRMED · `components/figure/labels.ts:21`

**Scope** — 17 of 108 <Figure> sites omit the labels prop, across 7 files in the compliance (7), regulator (5), provider (3), onboarding (1) and kyb (1) areas

**You see** — A Turkish compliance officer on /tr/compliance/concentration and a Turkish regulator on /tr/regulator see each figure annotated with the literal English words "SUPPRESSED", "DRAFT", "FOUNDER INPUT" and a "method ↗" link, while the surrounding page is fully Turkish. These chips are the product's data-provenance signal — the reader most needs to understand them and they are the ones left in English.

**Why wrong** — DEFAULT_FIGURE_LABELS is a hardcoded English object; Figure merges it with the optional `labels` prop, so omitting the prop silently yields English. The Turkish strings are already written and verified present in messages/tr/common.json (figure.suppressed = "GİZLENDİ", figure.draft = "TASLAK", figure.founderInput = "KURUCU GİRDİSİ", figure.method = "yöntem", figure.pairs = "{pairs} çift", figure.complete = "{value} tamamlanmış") — they are simply never read on these 17 sites. Same root shape as the methodHref default: an English-valued default on an optional prop turns an omission into a silent locale regression.

**Fix** — Make `labels` a required prop on Figure and FigureCell (pair this with making methodHref required — same 2-line type change, one compile pass fixes both classes). Each of the 7 pages already has a translator in scope, so supply figureLabels(t) as the register and desk pages do. Keep DEFAULT_FIGURE_LABELS only as the report renderer's fallback, or delete it outright since lib/report/i18n.ts:53 already builds the labels from reportT.

### 132. Switching language discards the query string, dropping the user's filters and pagination

🟡 MINOR · CONFIRMED · `components/app/locale-toggle.tsx:15`

**Scope** — Every page in the app (the toggle is in the shell header); 7 pages actually read searchParams — market/listings, market/matches, market/listings/new, register/consumption, register/audit, register/timeline, register/sources/new

**You see** — A user filters /en/market/listings?state=matched down to the matched listings, clicks TR, and lands on /tr/market/listings with the filter gone and the full unfiltered list back. On /en/register/audit?verify=1 the verification pane they had open disappears.

**Why wrong** — usePathname() from @/i18n/navigation wraps Next's usePathname, which by definition returns the path WITHOUT search params. The toggle then passes that bare path as href, so the query is dropped on every switch. The component's own comment says it re-prefixes "the current pathname" rather than string-replacing it, which is correct as far as it goes — it just never accounts for the query. The cost falls asymmetrically on Turkish users, since they are the ones who habitually toggle.

**Fix** — Add useSearchParams() and rebuild the href as an object: href={{ pathname, query: Object.fromEntries(searchParams) }}, which next-intl's Link accepts and re-prefixes correctly. The component is already 'use client', so no boundary change is needed.

### 133. A clipped table header is truncated with no title attribute, so a cut Turkish column name is unrecoverable

🟡 MINOR · CONFIRMED · `components/app/data-table.tsx:181`

**Scope** — 105 clip:true columns across the staff and customer areas; of the 94 whose header resolves to a message key, 2 have a TR label that exceeds the 22ch cap while the EN label fits — a Turkish-only truncation

**You see** — A Turkish desk operator on /tr/desk/matching/[listingId] sees the UBO column headed "gerçek faydalanıcı örtü…" (28 chars cut to 22) and cannot hover to read the rest; the English reader sees the full "UBO overlap". Same on /tr/register/price, where "Referans dayanağı dağılımı" (26) is cut and "Reference basis mix" (19) is not.

**Why wrong** — The .clip rule applies max-width: 22ch with ellipsis and white-space: nowrap to BOTH td and th, but the component sets title only on the body cell (line 219), never on the header (line 181). Truncation without a title is only acceptable when the full value is recoverable some other way; a column name has no other home. The defect is structural and locale-independent — it just cannot bite in English, because the EN labels were the ones measured when the 22ch cap and the per-column widths were chosen.

**Fix** — Set title on TableHead from the column's header string whenever clip is true, mirroring line 219. Then add a check to the copy gate that fails when any clip column's TR header exceeds min(22, declared width in ch), so the next long translation is caught at build rather than in the browser.

### 134. Breadcrumb and stepper landmarks are labelled in hardcoded English for Turkish screen-reader users

🟡 MINOR · OVERSTATED · `components/app/page-header.tsx:38`

**Scope** — 2 literal aria-label strings in live code, not 3: components/app/page-header.tsx:38 aria-label="Breadcrumb" and components/app/stepper.tsx:41 aria-label="steps". The auditor's third live hit does not exist — grepping 'aria-label="' over app/ + components/ returns exactly 4 lines, and one of them (components/app/org-switcher.tsx:5) is prose inside the file's opening block comment, not code.

**You see** — A Turkish user on VoiceOver or NVDA navigating /tr/register/commitments/[id] by landmark hears the navigation region announced as "Breadcrumb" and the onboarding progress region as "steps", in English, inside an otherwise Turkish page.

**Why wrong** — These are user-facing strings that happen to be invisible, so they slipped past both the reviewer's eye and the build-time parity gate (which only diffs keys that exist). The same file proves the project's own standard: every other label in the shell is threaded through the ShellLabels type — shell.tsx:116 uses aria-label={labels.areaSwitcher}, org-switcher.tsx:54 uses aria-label={labels.switcher}, and data-table.tsx:186 uses aria-label={sorted === 'asc' ? labels.sortDescending : labels.sortAscending}.

**Fix** — Add breadcrumb and steps keys to messages/{en,tr}/nav.json and pass them in as props, matching the labels-object pattern the shell and DataTable already use. Delete components/ui/breadcrumb.tsx, which nothing imports. Extend the lint rule proposed for placeholders to cover literal aria-label, so this class stays closed.

### 135. A Turkish report document is served inside an html element declared lang="en" with an English browser-tab title

🟡 MINOR · OVERSTATED · `app/r/[id]/layout.tsx:19`

**Scope** — The <html lang="en"> and the hardcoded English metadata title are real, and /r/[id] is indeed the only route with its own root html (proxy.ts excludes 'r/' from the locale middleware). But the assistive-technology half of the consequence is wrong: the report body IS correctly language-tagged — components/report/document.tsx:129 renders `<article lang={p.lang} data-report>`, so a screen reader reading the report …

**You see** — A Turkish recipient opens a forwarded report link whose report_lang is tr: the page content is correctly Turkish, but the browser tab and every link preview read "Exchange of AI — report", and the document declares itself English to assistive technology and to the browser's translate prompt.

**Why wrong** — The layout hardcodes lang="en" and a static English metadata.title, while the report's real language is known per request (page.tsx:33 reads vm.lang and builds reportT(vm.lang)). The content-level damage is already avoided — document.tsx:129 sets <article lang={p.lang}>, so the CSS text-transform: uppercase rules in globals.css DO apply Turkish casing correctly to the report body — but the html-level lang and the title are not covered by that fix. Note the layout's own comment already acknowledges the split ("lang is set per report by the page (on <article>)"), so this is a known partial fix rather than an oversight; the tab title is the part nothing covers.

**Fix** — Replace the static metadata export with generateMetadata({ params }), resolve the report the same way page.tsx does, and emit the title from reportT(vm.lang)('page.title'). The html lang cannot be resolved in a layout that does not see the report, so either move the lang onto the body from a small server component or accept the article-level lang and document that choice in the comment — but the tab title should follow the report language.


---

## Held back, then done

Four findings were not acted on in the first pass, each for a stated reason rather than by
omission. Every one of them was then asked for, and this is what each turned out to need.

**`/` now has a signed-out landing page.** It used to redirect a visitor with no session to
the sign-in form, which meant the only address a stranger could be given for this product
opened a password field: somebody sent a link met a form asking them to prove they were
already inside, with no way to find out what they were being asked to sign into. The page
is not a brochure. It carries the three claims the sign-in aside already makes — **read from
`auth.shared`, not restated**, so there is one set of claims about what this place is and it
cannot drift into two — and then does the one thing a brochure cannot: it shows what the
venue actually published today, through `publishedSeries()`, the same view, the same
least-privileged role and the same columns as `/series/[id]`. Nothing is asserted about the
product's quality; the published record is the claim. Signed in, `/` still resolves to the
seat's area exactly as before.

**`removeProviderAccountAction` is rendered.** It had existed since the step was built —
registered, permissioned on `register.source.revoke`, audited — and nothing called it, so a
mistyped external account id was permanent from the product's side and the list grew a bad
row with a correct one beside it. There is a per-row control now, behind a confirmation that
says what goes with it: a transfer is provisioned into one of these accounts, so taking the
last one off leaves a transfer nowhere to land. The column appears only for a seat that
holds the verb. Both actions on the step also name a destination now — neither did, so an
account could be added or removed and the list above the form did not change.

**The dead message keys are gone.** `settings.security.sessionRevoke` named a per-row
control that does not exist and was a promise in a copy file; `settings.org.edit` was
unused; six `auth.guard.*` keys — `notPermittedTitle`, `customerOnlyTitle`, `areaTitle`,
`permissionLabel`, `prohibitionTitle`, `onboardingRequiredTitle` — were written for a
`<Refusal>` title slot the component does not have. Eight keys in each locale, each verified
to have zero references before deletion.

**Theme and language are in an account menu.** Above `md` they used to take three of the
header's slots on all 131 pages, next to the controls people came to use, and sign out sat
separately in the rail. `<AccountMenu>` holds the identity readout, both settings and the
session's two verbs; the trigger still shows the name, so "who am I signed in as" is still
answered without opening anything. It is a `<Popover>` and not a `<DropdownMenu>`: `role="menu"`
requires menu-item children, and a theme group, a pair of locale links and a sign-out form
are none of them. The impersonation warning did NOT go in it — a warning behind a click is a
warning nobody reads — and is now a strip under the header at every width.

**One thing this pass found and did not do.** A sweep of all 4,447 message keys against the
source turns up roughly eighty more with no obvious reader. Most are false alarms —
enum glosses, `method.anchor.*` and `register.stranding.weakness.*` are looked up by code,
not by literal — but not all of them are. Finding 93 already asks for an unused-key check
in the copy gate, which is what would separate the two honestly; until that exists, deleting
on the strength of a grep would risk taking out a locale's only copy for a dynamic lookup.
