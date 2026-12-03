# ADR-0011 · Who sees a chart

Status: accepted — the audience by the founder (answer 1, 25 Sep 2026; `decisions/charts-audience.md` §0, §6); the
count arithmetic by the founder's default to SECURITY-R2 question Q8 (oversight Q-C8), 26 Sep 2026. Written at the
batch-1 closing gate (B1-R), because ADR-0013 cites this record and it had not been written down (SECURITY-R2 SEC2-041).
Related: ADR-07 (amber means transacted), ADR-0012 (least privilege), ADR-0013 (personal accounts).

## Decision

**Who sees a chart (founder, 25 Sep 2026).** Every verified customer — a customer organisation at KYB tier T1 or higher,
not suspended, through a person's own session that is not held or impersonated — sees the price chart of every published
series, in Simple and in Technical (`/series/[id]`; `lib/charts/entitlement.ts`, `chartFor` in `lib/charts/for.ts`).
Any seat qualifies: no officer and no grant is needed to read. History licensees keep what the licence sells:
machine-readable history (the history API and the dated-point API, `index.v_licensed_history`), the stamped Save and
Copy image, and redistribution. Index staff and the regulator are unchanged. te_staff receive no history. A refused
reader sees one sentence (`accessLine`) and a link only when they can act on it; nothing says "licence".

**Value differencing (F-3a), accepted and recorded.** A published value is a volume-weighted mean of the prints in its
window, and each published day carries its print count `n`. When exactly one print enters the window and none leaves
between two published days, `p_new = n·V(t) − (n−1)·V(t−1)` recovers that print. Before this decision the licence
limited only back-collection: anyone could poll the free headline every day and build the same series going forward.
After it, every verified customer can read every published day at once. The founder accepted this on 25 Sep 2026.

**Count differencing, accepted and recorded (SECURITY-R2 SEC2-041, 26 Sep 2026).** Every verified customer's chart
payload also carries each day's `n`, counterparties `cp` and `pairs` back to launch. Counts can be differenced the same
way: `e(t) = n(t) − n(t−1) + e(t−W)` rebuilds how many prints entered the window on each day — the SR2 probe rebuilt 100
of 116 days. The default the founder's Q8 builds is to KEEP the data: a verified customer keeps per-day `n`, `cp` and
`pairs`, because the same counts are printed on each day's free headline ("Based on {n} transactions from {m}
counterparties"), and hiding them from the chart would hide nothing from a patient reader. This record names the count
arithmetic next to the value arithmetic so that neither is an accident.

## What still holds

1. Nobody outside the index administrator and the regulator receives p10/p90, prints, the `n_tx` series or the band.
   The controls are 0705's revoke, the `FixingPoint` key allowlist, and the chart checks C6 and C14.
2. A customer receives exactly the sequence of published headlines, never a field the free headline does not print
   that day. Since 0709 the non-latest days of `index.v_series_history` return NULL for `basis_composition`,
   `attribution` and `flag_reason` to anyone who is not a history licensee, the index or the regulator (SEC2-044).
3. te_staff receive no history (C10; the founder's answer 5 on least privilege). The desk brokered prints and is the
   party best placed to difference them.
4. The audience is identified: KYB-checked organisations bound by the customer agreement, not anonymous visitors.
5. No stamped image and no CSV leaves the chart for an unlicensed reader.
6. The Market's weekly activity count carries no count for the week still open (0051, SEC2-043), so a count cannot be
   differenced night over night; the chart draws a gap there and says "The current week's count appears once the week
   has closed." (`market-common.activity.openWeekCount`, on the activity sheet and the Technical data window).

## What this is not

It is not a fix to the arithmetic. That fix is oversight decision O-1: publish a new value only when at least three new
prints entered the window, or hold the value. O-1 stays open and is the only control on the arithmetic itself
(charts-audience Q2, oversight Q-C8). The single-print assessment days of SEC-023 are decided by the same body, and
charts inherit that decision automatically, because `v_series_history` reads `v_public_headline`.

## Corpus

05 §5 ("history is a licensed feed; the free tier is the current-day headline") is amended for the screen: on-screen
history is part of being a verified customer; machine-readable history remains the licensed feed.
