# ADR-0002 — Deviations from the corpus (deliberate)

From the plan's "Deviations from the corpus" table, plus P0-level additions. Each has a
trigger under which it is revisited; the open ones are also in `docs/debt-register.md`.

| Corpus | We do | Why / trigger |
|---|---|---|
| Python server (05 §8, 16 §3.1) | TypeScript end-to-end (Next.js Server Actions + `lib/queries`), every doc 16 discipline kept | Founder decision, 14 Sep 2026 |
| YAML per commitment (16 §4.4) | UI form with `clause_refs` + `pnpm te commitment load <yaml>` import/export | 14 W1 Ç3; the review discipline is kept |
| WeasyPrint (16 §8) | `@react-pdf/renderer` from the same view-model; Geist from four static TTFs vendored under `public/fonts/pdf/` (no runtime read from `node_modules`; they were `@ibm/plex-*` until Round 4 · Part 2, debt #19) | No browser binary in the build |
| cron + CLI (16 §3.2) | Postgres `ops.job` queue + `pnpm jobs run` + Vercel crons (`vercel.json`) | The whole system has nightly jobs |
| No auth / multi-tenancy / alerts at v0 (16 §2) | Better Auth + RLS + alerts now | Whole-system scope |
| Live connectors (14 W1) | Mocks from fixtures + real CSV parsing (AWS CUR as a CSV subset, not Parquet) | Founder: everything mocked |
| `stranding_forecast` / `commitment_spread` folded into `report_run` (16 §7) | Kept as tables (PRD §2.3.3 / §2.6) **and** embedded in `report_run.results` | Desk baselines FK to an immutable forecast row |
| `sslmode=verify-full` (16 §10.9) | `disable` for the Docker-local database only | Trigger: the first non-local Postgres |
| 2·2 venue (04 §5–7, 08 §3–4) | Not built; hooks kept (`market_form`, `reference_basis` incl. `venue_print`, `fee_engine='notional_take'`, full `sanction_step` / `tm_rule` enums) | Scope decision |
| `tr_TR.UTF-8` database locale (delivery.md §1.4) | ICU collation `tr_tr` in `db/init/00-extensions.sql` on the development image (`postgres:17-alpine`, no glibc locales); the `lc_numeric='tr_TR.UTF-8'` NUMERIC text-I/O test runs on a Debian `postgres:17` built with `localedef` (`db/init/tr-locale/Dockerfile`, the `tr-locale` compose profile on 127.0.0.1:5434, the CI job `db-tr-locale`, `tests/db/numeric-locale.test.ts`, which skips with its reason when that server is absent) | The trigger fired in Round 4 · Part 2 (debt #15, 12 Oct 2026); the development image stays alpine; the CI job's first run waits for the founder's first push (connect-list row 49) |
| next-intl `useFormatter` / ICU number formatting | Banned by ESLint and the copy gate; every figure arrives pre-formatted from fmt-v0 as a `{value}` placeholder | ADR-19; Invariant 9 |
| Locale prefix `as-needed` (fc/website pattern) | `always` — `/en/…` and `/tr/…`, never a bare path | An authenticated app shares links; the URL must carry the language |
| Corpus 20 (assignment market structure: the `consent_status` row, the trust table, the `days_to_consent` metric) cites a "19 §5 consent-authority register" | 19 §5 is "Provider by provider" (the phase ladder per provider) and 19 holds no consent-authority register at all; the build follows 20's definition: `market.consent_authority` (`db/migrations/0007_market.sql`) and `market.v_provider_consent_request` (0016) | Erratum, recorded 12 Oct 2026 (debt #20): the founder corrects 20's citation or adds the register section to 19 whenever wanted; nothing in the product waits on it |
