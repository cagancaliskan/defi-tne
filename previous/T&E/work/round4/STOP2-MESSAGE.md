# Founder stop 2 — Round 4 · Part 2 (12 Oct 2026, 15:10)

## Decisions I took while you slept (reversible; say the word)
1. **Passkey button** reads "Use a passkey" (TR "Geçiş anahtarı kullan"), not "Sign in with a passkey": the longer label
   collided with every journey's "Sign in" click (56 failures) and the short one is the better word.
2. **Personal accounts on the demo (mock) bundle** sign the provisional personal texts (your Q1): a personal account's
   Home row now says an ID check unlocks buying and selling, not only the charts. Production still refuses until counsel.
3. **Personal NDA version** records `nda-v1-personal` (W1b, L-TRANSFERS) so the signed record names the text the person
   actually read; the company version is untouched.
4. **Compliance › Members** gains one sealed search box (name or organisation, never email; POST; one audit row per search).
5. **Prices subscriber** column is `email_sha256`, not the plan's `email_key` (the schema lint bans `*key*` columns).
6. **Job names on /admin**: "Weekly prices email", "Lost phone recovery", "Desk weekly figures" (TR in the review list).
7. **The `@better-auth/passkey` plugin** is pinned to 1.7.4 (the only release whose peer is better-auth ^1.7.4).
8. **A role's three places** (globals.css, lib/cn-roles.ts, the codemod) — from Part 1, recorded in ui-rules §11.
9. **Staff email fence** (#60) is enforced by the database for direct reads (column grants + a masked view) and by a code census for the two mail-sender functions; a database-level fence for those two is recorded as debt #91 for a later migration.
10. **The regulator does not read the two-step recovery table** (0112): a named exemption, since the table holds no tenant data; say the word and it becomes a GRANT.
11. **Provider Requests rows** keep their delivery sentence on a carve-out-covered slice; the carve-out fact is on the sheet.
12. **Two-step recovery job**: claim and clear happen in one transaction, so a failed clear is retried, never stuck "done".

## The register at the end (`docs/debt-register.md`, held by `tests/perimeter/debt-register.test.ts`)
- Rows 1–92: 0 open. 78 struck with a dated citation (22 before Part 2, 56 by Part 2) · 10 Vendor stage → Part 3 with their CONNECT LIST row (#1, #2, #4, #5, #7, #12, #13, #14, #79, #80; #3 and #6 struck in part) · 1 Counsel stage (#10, carrying #81 and the production half of #82).
- Three things found while closing are folded into their rows as "pending your line": the DB-level fence for the two mail-sender functions (#37/#91), the regulator's read of the recovery table (#48), the Re-freeze control not drawable on the seed (#65).
- `docs/connect-list.md`: 49 rows, every mock adapter tied to one (`tests/perimeter/connect-list.test.ts`).

## Lines only you can give (nothing waits on them)
- The Turkish native review: `docs/build/reports/r4-tr-review.md` (every new or rewritten TR key).
- Personal legal texts beyond the three you named (finality, telemetry, marketing acknowledgements): drafted provisional; counsel.
- Passkey rpID/origin per domain when the domain exists (CONNECT LIST row 44).

## Proof (slot 8, the full run after the last code lane, no lane running)
- EN journeys + a11y: 657 passed, 50 skipped by design; TR set (budgets, smoke, charts, passkey, personal): 222 passed.
- Strict budgets, no report mode, both locales: 69 pages · 80 sheets · 366 measurements · 0 held as debt; every row green
  except the index Propose sheet, which rendered empty after the last fix (a server component calling a client helper) —
  fixed and re-measured in slot 9: green in EN and TR, the index journey (11 tests) and the smoke row green too.
- New journeys green in both locales: passkey (virtual authenticator), two-step recovery, the no-JavaScript CSV path.
- The 23 sheets that were never measured before now have gate exhibits and rows; sheet debt is empty.

## Where things stand
- Part 1 closed (stop 1 write-up: `work/round4/STOP1-MESSAGE.md`; contact sheets on your Desktop).
- Part 2 closed: the register at zero open rows, the CONNECT LIST created, ADR-0017 §2 written.
- Part 3 stage A started: L0 (governance) and L1 (adapter core) are in; the six remaining batches follow two lanes at a time.
- Still for the end of the round: the one gate (full e2e EN+TR, a11y, db, golden, perimeter, contract replay), the demo
  database rebuild (it is 13 migrations behind the tree and is rebuilt clean at the gate), user guide edition 3.
