# Founder stop 1 — Round 4 · Part 1 (final, 12 Oct 2026 02:10)

## Decisions I took while you slept (each reversible; say the word and it flips)
1. **D1 phone bar** only on pages owned by one of the seat's menu entries; elsewhere the back link is the way back. A new finding "a dead end" guards it.
2. **D2 navigation ink**: the current item is a light grey fill with bold text; a chosen value (toggle, radio, pressed chip) stays solid. Recorded that WCAG 1.4.11 is met by weight + ink + `aria-current`, not the fill's contrast.
3. **D3 sign-up** fits one screen at 390×760 (measured 760 = 760), CSS-only; the P03 budget row lost its phone-fold allowance.
4. **D4 landing** hero CTA uses the control radius (`h-11 rounded-lg`) — the C3 amendment; step chips became words; closing CTA stays outline.
5. **D5 chips**: "in progress" is grey; only needs-you / done / refused are painted.
6. **D6 series page**: the kind ("Index"/"Assessment") and the revision are words in the meta line, no chips — debt row 89 closed without an override.
7. **D7 Market**: Open/History/Money became one selector; Activity and Price chart share one ⋯ menu; Follow lives in the ⋯ of "Your transfers".
8. **D8 technical chart**: both rails closed by default; P09t re-counted to the measured value.
9. **Type roles**: seven sizes, every screen file moved by a rerunnable codemod; 79 line-height overrides removed (page rhythm tightens a little); three kept on purpose (box toggles, the printed figure row, the sign-up label row).
10. **The `.pnl` shim** retired from 17 files; fact lists that were 6 px rows keep that rhythm via `dense`, every other list is the house 10 px row.
11. **Page ceiling** 45 → 47 (prices pages, Part 2) → 51 (legal pages, Part 3), on your plan approval.
12. **Catalog deviations recorded** (`docs/ui-rules.md` named-deviations table): C1 the hero CTA goes through the locale Link; C2 the CTA carries the data attributes the budget harness counts; C3 amended this round — the call site passes `h-11 rounded-lg`; C4 the marquee's attribute renamed so it cannot collide with a delta's direction.

## What I checked on the contact sheets (52 pairs)
- Home: the boxed work list is gone, rows sit on the page's x, the current menu item is the light grey fill. Nothing else moved.
- Market (seller): one "Open ▾" selector where three tabs were; status chips grey; the Prices link in the header; "Your transfers" rows stop repeating the instrument. One blemish found and fixed: the settled-price row read "document" because the inbox normalised its kind away — it now reads "Settled price" (raw kind passed through; Home rows too).
- Sign-up at 390: one screen, no scroll, fields h-10, chooser two-up, hints folded into the labels.
- Payout change sheet: unboxed facts, "What happens next" fold, the act docked in the footer.
- After-sweep: 123 rows · 984 shots · 0 findings; totals under the ratchet (controls 337/355, words 4847/4986, chips 88/93).

## What you see
- Before/after contact sheet: `~/Desktop/Exchange-of-AI-R4-Part1-BeforeAfter.zip` (Home, Market SO/BO, Prices, a series, Settings, a record sheet, sign-up, landing × 1440/390 × light/dark).
- Strict budgets (no report mode): EN 66 pages · 56 sheets · 308 measurements · 0 failing · 0 held; TR 66 pages · 56 sheets · 308 measurements · 0 failing · 0 held; BUDGET_DEBT empty, 6 overrides.

## Lines only you can give (nothing waits on them)
- P03: keep the one-screen sign-up as the rule for every auth page, or only sign-up?
- D2: happy with grey location fill + bold, or back to the solid fill for the current menu item?
- The 79 removed line-height overrides: keep the tighter rhythm (my call) or restore the old spacing on sheets' hero numbers?
- Turkish copy review list (Part 2 writes it to `docs/build/reports/r4-tr-review.md`).
