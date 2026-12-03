# Round 4 · Part 1 — Budgets, polish, the one-screen phone sign-up (planner's wording for the lanes; the plan file
~/.claude/plans/now-we-must-turn-abundant-lollipop.md "# Round 4 → PART 1" is the condensed, approved version)

## D1–D8 (TAKEN, 11 Oct 2026)
D1 phone bottom bar only on a page owned by one of the seat's menu entries; elsewhere no bar, the sticky header's back link
is the way back. D2 `--accent-ui` = light LOCATION fill (light oklch(0.925 0 0) ink 0.145; dark oklch(0.34 0 0) ink 0.985;
print as light); a chosen VALUE (toggle, radio, checkbox, switch, pressed filter chip) keeps the solid bg-primary. D3 one-
screen phone sign-up, CSS-only. D4 landing: hero CTA `h-11 rounded-lg` (C3 amendment; cta.tsx untouched); step chips →
words; closing CTA stays outline. D5 STATE_PAINT.progress = undefined (grey); status columns keep chips; titles none;
attributes as words. D6 series page: kind word first in the meta line, revision as words (debt #89 closes; also S44). D7
Market: Open/History/Money → ViewSelect; Activity + Price chart → one ⋯; Follow into the ⋯ of "Your transfers". D8 technical
chart: drawing rail + panel rail closed by default (Draw / Panel open them); P09t override re-counted.

## 1. Polish system
1.1 Type roles in @theme: caption 12/16 (hints, stamps, footers, chip text; replaces text-[12px], house text-xs) · footnote
13/18 (labels 500, secondary lines, meta; text-[13px]) · body 14/20 (body, cells, nav, row titles 500; text-[14px], text-sm)
· callout 15/22 (h2 500, landing paragraphs; 15/16px, text-base) · headline 17/24 (landing card titles) · title 20/26 (h1
600; 20/22px, text-xl) · display 24/30 (.kpi, sheet hero numbers, landing h2; 24/28px, text-2xl). Base: body 14/20, h2
15/22, h3 14/20, h4 13/18, .label 13/18, .kpi 24/30. Delete a leading-* equal to the role default; overrides only in
components/landing/** and /method as text-callout/6. house-style rule 9: no text-[Npx]/named size in SCREEN code (report/
print exempt; negative controls). Goldens via UPDATE_GOLDEN=1 with the REVERSE TOKEN MAP proof (apply the map to the new
golden HTML, diff to the old: byte-identical). workspace-kit sha256 re-pinned per its own comment; literal class strings in
workspace-render, observations, inv-17-figures move.
1.2 Radius tiers: inline 6 (InlineLink hover, kbd) · item 8 (rail item, PageTabs, settings nav, row hover, note box) ·
control 10 (Button, Input, select, chooser, every CTA) · container 14 (Card, auth card, catalog dialogs) · capsule full
(StateChip/Badge, bottom-bar current capsule, identity dot — only these).
1.3 Hairlines kept as structure: app header rule, rail edge, PageHeader rule; thead + row rules, list divide-y; sheet
header/footer rules, site footer, settings rows; Market region rings. Removed: the box around anything that already has row
rules — WorkList, non-`fill` DataTable, EmptyState (box + background), KeyValueList default bordered=false (divide-y px-0),
offers/rows tables; the landing FAQ box + divider; the bell's bordered count; `.pnl` (lane Y retires all 15 files). Rule: at
most one hairline between the h1 and the first row (the thead rule is the only allowed second). workspace-kit DataTable/
SellerTable hashes re-pinned with the "put the removed classes back, it hashes to the old pin" proof.
1.4 Navigation ink (D2): nav-group.tsx CURRENT gains data-active:font-medium; PageTabs + settings nav keep classes; toolbar
ChipLink aria-pressed → bg-primary text-primary-foreground; KindRow/stepper/progress-line keep bg-accent-ui (now light).
contrast.test.ts: AM-W1-4 describe → "the location fill" (ink on fill ≥ 4.5; ΔE floor vs --muted/--sidebar-accent); the
accent-ui MARK pairs (3:1) leave pairs() (WCAG 1.4.11: aria-current + weight + ink carry the state); "needs you vs the
accent" pin recomputed; settings-layout + selection-variants unchanged.
1.5 Header chrome: inbox-sheet.tsx bell trigger outline → ghost; CommandPalette trigger = stock Button variant="ghost"
size="icon" (md:w-auto md:px-2.5; label + ⌘K kbd from md). 1.6 Fold marker: globals base `summary { list-style: none }
summary::-webkit-details-marker { display:none }`; fold.tsx exports FoldChevron (lucide ChevronRight size-3.5 muted,
group-open:rotate-90, motion-reduce:transition-none, aria-hidden) before the summary text; hint float-right → ml-auto in a
flex summary; adopted by fold, refusal, session-actions, provider record, consent-documents, csv-form; fold.test.ts: "the
chevron is aria-hidden". 1.7 Alignment: WorkList fills the well (drop lg:max-w-[60rem] on the list + data-work-after; row
sentences max-w-[68ch]; the action column ends where the PageHeader actions end); rows -mx-3 px-3; the fit well p-4 md:px-6
(horizontal only); KV rows, form labels, first table cells (pl-0 unboxed), list rows on one x; no -mx-3.5 hacks; forms one
column max-w-[28rem], w-full fields, numeric pairs grid-cols-2. 1.8 Control heights: page-level actions h-8; sm (h-7) only
in-row/toolbar (audit the 144 uses; PageHeader actions + sheet footers → default); phone docked h-11, auth fields h-10, bar
≥ 44; landing CTAs h-11. 1.9 Sheet (route-sheet.tsx): `status` slot under the name-only title (chip + stamp, footnote,
muted); body px-4 md:px-6 pb-8; footer slot pb-[calc(0.75rem+env(safe-area-inset-bottom))] holds the act (right on
desktop, full width on phone); subject first (.kpi when about one number, else unboxed facts), sections 24 px apart,
detail in Folds; `[data-sheet-footer]`. 1.10 Chips (D5). 1.11 Fields: label 13/500 foreground above; `*` muted; hint
caption muted only where a rule needs one (hintBeside ≤ 4 words); error caption destructive role=alert below; input h-8
desktop, max-md:h-10 in components/auth/field.tsx (Field + SelectField). 1.12 Tables: unboxed; numeric right-aligned
tabular with Column.width (money 12ch, rate/count 10ch, date 14ch, chip 16ch); when every column declares a width DataTable
renders table-fixed w-auto max-w-full; Offers (lane C) and Prices (lane D) get widths. 1.13 Settings rows = KeyValueList
grammar (label 13/500 muted, value 14 foreground, detail caption).

## 2. Sign-up at 390×760 (D3) — 760 − header 56 − footer 87 = 617 available
auth-card.tsx flow on phone: frame pt-4 pb-4 md:pt-10 md:pb-10; Card max-md:ring-0 max-md:bg-transparent
max-md:overflow-visible, [--card-spacing:0px] md:[--card-spacing:--spacing(6)]; lede max-md:hidden. signup-form.tsx: legend
max-md:sr-only; chooser two-up at every width (grid-cols-[1fr_auto_1fr]; horizontal Separator dropped; KindRow max-md:h-10
max-md:py-0 max-md:items-center; kind hint max-md:sr-only); tick mb-3; with showRegistration Country + Registration in one
row (grid grid-cols-2 gap-3 md:contents), registration hint max-md:sr-only, a one-line signup.freeMailNote under Email
(md:hidden, aria-live="polite"; EN "No company domain, so we check the registry." TR "Şirket alan adı yok; sicili kontrol
ederiz."). field.tsx: mb-4 max-md:mb-3; label row + `*` leading-4; new phoneHint?: 'show'|'sr' (sign-up passes 'sr' for
email + organisation hints); password uses hintBeside. password-field.tsx Show button max-md:top-1.5. form-parts.tsx
SubmitButton gains className (max-md:h-11). Arithmetic (company, corporate email): 16 + 26 + 16 + 42 + 16 + 5×74=370 + 32 +
44 + 16 = 578 ≤ 617 (39 slack); personal 524; company free-mail 599 (18 slack); TR labels one line at 358 px; controls
10–11 ≤ 12. No two-step. A refused submit may scroll. Tests: P03 drops phoneFold, decision "fits 1440×810 and 390×760 whole;
founder, Round 4"; personal-forms.test.ts keeps its 3 assertions + legend sr / inputs h-10 / hints sr; auth.spec.ts new
390 test (company, free-mail, personal × EN/TR: scrollHeight ≤ innerHeight + 1); re-measure P02, P05–P07v, P09c/cw/cp at
390 (field.tsx is shared; the contact form gets the unboxed flow card too).

## 3. Landing (D4), lane L
hero.tsx wrapper lg:grid lg:min-h-[calc(100svh-6rem)] lg:grid-rows-2, the catalog hero in lg:row-start-2 lg:self-center
(h1 ≈ 461–611 px at 810 → P01 title fold holds); tagline keeps lg:items-end; CTA className 'h-11 rounded-lg'.
how-it-works.tsx drops shadow-md; step-stack.tsx h-[46svh] → h-[36svh] (check the tallest card at 390×760 and 1440×810);
each card shows its gloss as a muted footnote word data-landing-state={code} instead of StateChip. who-for.tsx offsets ''.
questions.tsx: remove border-y md:border-x, md:border-e, title border-b; md:grid-cols-[1fr_2fr] gap-12; divide-y + the
chevron. closing.tsx outline h-11 rounded-lg. landing.spec (f): one [data-landing-state] and no chip per card; no section
holds a chip; P01 override loses its chips clause.

## 4. Measure, registry, seed
measure.ts (lane A): (1) metric chromeInScope + finding "the shell chrome is inside <main>"; (2) hueMarks skips
mark.closest('[data-delta]') (+ FIXTURE_DELTA_HTML self-test in budgets.spec: red rect outside → 1 mark; green inside → 0);
(3) sheet scope: a covered bar (elementFromPoint at its centre not inside it) is not a limit, barTop null; docked() stops
at the sheet root and [data-sheet-footer] counts as docked (body held to vh − 34, the docked footer to vh); (4) new phone
finding "a dead end" (customer seat, 390, scope main, no bar, no [data-shell-back]); (5) the bottom-bar rule stays "≤ 5,
exactly 1 current, when drawn"; header comments rewritten for D1.
budgets.ts (R1 now; R2 final numbers in wave 3): P01 override drops chips clause; P03 drops phoneFold + decision; P09t (R2)
override controls.max = lane D's measured count; P14 (R2) only if still > 9 after lane E: set.controls.max 12; P33
COLUMN_SIX.push({ key: 'admin.audit', why: 'examiner chain: when · who · action · resource · hash · previous hash' }); S05
comment; S16 set { charts: 'none', filled: { max: 0 } } (S06f precedent); S18 set { filled: { max: 0 } }; P31/P32/P35
decision text only (the bootstrap door is outline; its sheet S60/S61/S62 holds the filled submit); BUDGET_DEBT: delete all
8 rows + SEED_ROUND const (machinery stays); TOTALS (R2) ratchet hints (lower only), measuredOn/measured.
routes.ts (R1): remove `skip: DEMO_SET_HAS_NO.{request,hold,kyb,halt,pack}`; S30 query accepts listing:transfers:gate-pack.
Gate seed (inside `if (ctx.scenario === 'gate')`; the demo never sees it): S04 market.rfq state open, tenant anadolu-enerji,
instrument openai_gc, deadline fromEpoch(1, 6) (db/seed/market-buyer.ts); S27a a GATE_EXHIBITS listing + one unreviewed
compliance.screen_review due fromEpoch(0, 4) (transfers.ts + compliance.ts); S27b gate-only customer tenant:gate-applicant
with no members + a kyb_check status pending (tenants.ts + compliance.ts); S29 one ops.halt scope instrument_listings on an
instrument with no listing in the demo set (check neocloud_top; halted_by the coverage head of compliance) (compliance.ts);
S30 GATE_EXHIBITS += { key: 'gate-pack', …, until: 'settled_pack' } (transfers.ts; try-match untouched); P23e/S33e one
core.lead kind contact interest question locale en (desk.ts); walkthrough.ts gate checks for all six.

## 5. Budget fix list — as the plan file. ## 6. Lanes — as the plan file; lane A's shell wrap:
  <div data-shell-column className={cn('flex min-w-0 flex-1 flex-col', fit && 'md:h-dvh', bottomBar ? '[--bottom-bar-h:3.5rem]' : '[--bottom-bar-h:0px]')}>
    <header data-shell-chrome className="sticky top-0 z-50 …">…</header>
    {impersonating ? <ImpersonationNotice … /> : null}
    <SidebarInset id="main" className={fit ? 'min-w-0 md:min-h-0' : 'min-w-0'}>{well}</SidebarInset>
  </div>
bottomBar = customer && railItems.length > 0 && railItems.length <= BOTTOM_BAR_MAX && railItems.some((i) => i.current);
keep the literal line `const BOTTOM_BAR_MAX = 5`; fit well p-4 md:px-6; strip root role="region" + aria-label; a11y.spec adds
a 390 /settings test as owner (no bar, back link visible, axe clean). Lane T: DOCK class →
max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)+env(safe-area-inset-bottom)+0.5rem)] with the workspace-kit pin updated.
Lane B: TRACKING_ALLOW — `print:tracking-[…]` still matches the scanner; UPDATE_GOLDEN=1 diff limited to the full row and
the quiet tag. Lane R1 runs pnpm test:db then rfq, wants, market-happy, compliance, halt, desk-enquiries, admin, index,
smoke, full-lifecycle (EN); watch halt.spec "the list leads with it", admin's Organisations count (+1), Anadolu's open
request; hands over BUDGETS_REPORT=1 BUDGETS_ONLY=S04,S27a,S27b,S29,S30,P23e,S33e.
