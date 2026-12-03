# Hafta 1 — inşa paketi

**Hafta 1 · 31 Ağustos – 4 Eylül 2026** · Sahibi: **Ç** · Maddeler: Ç1 – Ç6

Kaynak: `dit-strategy/` korpusu. Her şey birebir çıkarıldı — SQL, endpoint, scope, mail metni, counsel soruları, yasak kelime listesi. **Kaynak dökümanı açman gerekmiyor.**

**Uydurulmuş hiçbir şey yok.** Korpusun belirtmediği yerler `FLAG` ile işaretli — orada karar senin.

> Doc 16 haftaları **26 Ağustos**'tan sayıyor, `14-yc-roadmap.md` **31 Ağustos**'tan ve o geçerli. Aşağıdaki gün numaraları doc 16'nın; takvim tarihi roadmap'in.

Kim ne yapıyor: `atama.md`. Gün gün sıra: `week-1-checklist.md`.

---

Source corpus: `/root/dit/docs/`. Everything below is copied from the documents; my own additions appear only under headings marked **FLAG** or **Conflict**.

Calendar of record: `14-yc-roadmap.md` counts from **Monday 31 August**; Week 1 is **31 Aug – 4 Sep**. `16-technical-execution-plan.md` counts days from **26 August**. Doc 16 §12: *"This document counts weeks from 26 August; `14-yc-roadmap.md` counts from Monday 31 August and governs."*

**FLAG — role assumption.** The task frames one solo technical founder, but doc 14 §1 splits the work between **Ç** (build) and **CF** (sell/legal/brand/desk). Doc 16 is written for *"One technical founder. No engineering team."* All six Ç items below are the Ç column only. Doc 14's Week 1 also assigns 8 CF items (120-name list, 40 emails, two counsel engagements, desk list, 15 desk emails, marketing-constraints policy signature, standard legal pack, signing-entity question). If there is no CF, those are unowned.

---

## Day-by-day, Days 1–7 (doc 16 §9, "Week 1 — the spine, on synthetic data")

Verbatim:

> **Day 1.** Repo, `uv`, Fly app + Neon DB, migration runner, `001_core.sql` through `commitment`, Typer CLI skeleton, `audit_event` with the hash chain. CI: `uv lock --frozen`, GitHub Actions pinned by commit SHA, secret scanning with AI-key patterns. Half a day of security scaffolding you will never come back and do.
>
> **Day 2.** `usage_line` + `price_point` with the `EXCLUDE` constraint. Rate-card loader. Hand-enter current published rates for ~40 models across five providers into `rates/*.yaml`. Unglamorous, load-bearing, and it is the day you learn the pricing surface.
>
> **Day 3.** `CanonicalRow`, the ingest core, the natural-key idempotency, validation checks 1–7. `T&E ingest --adapter passthrough`.
>
> **Day 4.** Adapters: `anthropic_console_csv`, `openai_usage_export`, `azure_cm_export`. Fixture files for each. Round-trip tests.
>
> **Day 5.** `dtok-v0`: the pure function, the weights, the model→grade YAML. **The two cache-accounting fixtures** — Anthropic exclusive, OpenAI inclusive — as named failing-then-passing tests.
>
> **Day 6.** The reconciliation harness. Monthly cost sum vs a stated invoice total, 0.5% gate, and the block that prints it. **This is the day that decides whether anyone believes the product.**
>
> **Day 7.** Buffer. Do not schedule work here. If you somehow do not need it, read the Anthropic Admin API docs and write the adapter signature.

**Conflict to resolve on day 1.** Doc 16's day-by-day puts the *live* Anthropic/OpenAI Admin API connectors in weeks 1–2 and week 4 respectively, with days 3–4 spent on CSV adapters. Doc 14 Week 1 requires **both live Admin API connectors ingesting by Friday 4 Sep**. Doc 16 §2 concedes the point twice in its own table: *"**Anthropic connector** (Admin Usage + Cost API) | **In** — week 1 (`14-yc-roadmap.md` W1 ships both connectors by Fri 4 Sep)"* and *"OpenAI connector | **Week 1–2** — the roadmap of record puts both connectors in W1; this document previously said weeks 4–5."* The roadmap governs. The day-4 adapter slot is where the two live connectors have to go, and the CSV adapters compete for the same day.

Also note the "Ships by Friday 4 Sep" gate (doc 14): *"two connectors ingesting Ç's own OpenAI and Anthropic organisations · commitment-terms form · CI lint rule green"* — the day-6 reconciliation harness and days 2–5 rate cards / dTok are **not** in doc 14's Friday gate, but doc 16 treats day 6 as the highest-value component in v0.

**Booked on day 1, not later (doc 16 §1.6):** *"Book the day-15 customer call now, before you write a line."*

---

## Ç1 — Repo and infrastructure

### The instruction, both sources verbatim

Doc 14 §2 W1, Ç item 1:

> Repo, one service, Postgres, a single tenant model. Deploy target: one small VM or Fly.io. No Kubernetes, no microservices, no queue you did not need on Monday.

Doc 16 §9, Day 1 — see above.

### The technology choices and the reasoning given (doc 16 §3.1)

Four constraints govern every choice: **one developer**, **three weeks**, **financial data that has to be exactly right**, **no ops work**. A fifth is implied: nothing here may become a migration you regret at month nine.

| Layer | Choice | The one-line case |
|---|---|---|
| Language | **Python 3.12** | The work is numerics-shaped. `numpy`, `scipy`, `pandas`, `tiktoken`, `pyarrow` are all Python-first, and 3.12 has universally mature wheels — you cannot afford an afternoon compiling `scipy` on 3.14. Same pin as the PRD, so there is no fork later. |
| Packaging | **`uv`** + `uv.lock` | Fast enough that you never batch dependency changes, and the lockfile carries integrity hashes, which is half of §10 item 5 for free. |
| Web | **FastAPI + Jinja2, server-rendered** | Perhaps eight routes. No React, no Next.js, no build step, no API client generation, no CORS. |
| DB | **PostgreSQL 17** (Neon) | See below. Non-negotiable. |
| DB access | **`psycopg` 3 + plain SQL + Pydantic row models. No ORM.** | See below. |
| Migrations | **Numbered `.sql` files + a 30-line runner** | The schema *is* the specification here. You want to read it as SQL. |
| Numerics | **`numpy` + `pandas`** | Polars is better and you do not need better at 100k rows. |
| Charts | **`matplotlib` → inline SVG**, rcParams stripped | Renders inside the PDF engine, no browser, no JS. |
| PDF | **WeasyPrint** | Pure Python, deterministic pagination, no 400 MB Chromium layer, no headless-browser flakiness in a cron job. |
| Hosting | **Fly.io**: one web machine, one cron machine, same image | `fly deploy` from a laptop. No Kubernetes, no Terraform, no VPC diagram. |
| Secrets | **Fly secrets** (`fly secrets set`) | Encrypted at rest, injected as env, never in the repo, never in the DB. |
| Errors | **Sentry**, `send_default_pii=False`, `before_send` scrubber | |
| CLI | **Typer** | Your actual UI for three weeks. |
| Lint / types | **`ruff`**, `mypy --strict` **on `T&E/compute/` only** | Deliberate asymmetry (§3.3). |
| Tests | **pytest**, coverage gate on `T&E/compute/` and `T&E/ingest/` only | |

### Where the doc argues (doc 16 §3.2), condensed to its load-bearing claims

**Postgres, and specifically not anything else.** *"This is a ledger problem wearing a FinOps hat. `NUMERIC(20,6)` gives exact decimal arithmetic — a float in a money column surfaces as a 0.6% reconciliation break at month four and costs you a week to find. `EXCLUDE USING gist` over `tstzrange` makes overlapping rate-card windows structurally impossible, converting a class of silent double-counting into a failed INSERT. `GENERATED … STORED` keeps derived columns where they cannot drift from the code. `REVOKE UPDATE, DELETE` makes append-only a grant, not a convention. RLS waits for you in week 4 with no new infrastructure."*

Against the alternatives: *"SQLite is tempting for a single-tenant v0 and wrong — no `NUMERIC`, no exclusion constraints, no RLS, and you would migrate under deadline pressure exactly when you first have real customer data. A document store discards every invariant above. DuckDB is an analytics engine, not a system of record. TigerBeetle is right at 10⁵ transfers/second and you will not see 10³ for years."*

**Neon specifically**, *"for branching (`neon branch create replay-2026-08` before re-running an ingest against real data is worth the subscription), PITR and scale-to-zero. If a partner's procurement demands a named region and a hyperscaler DPA, move to RDS — it is a connection string. Do not let that possibility make you build on RDS today."*

**No ORM — a correctness argument, not a speed one.** *"Every meaningful query here is analytic: window functions over daily series, `GENERATED` columns, range overlaps, `GROUPING SETS` for the rollups… `psycopg` 3 with `row_factory=class_row(Model)` gives typing without a mapping layer."*

**FastAPI without a frontend framework.** *"The deliverable is a report; a report is a document; documents are HTML… Next.js is the eventual answer, and the eventual answer is week 10."*

**WeasyPrint over Playwright.** *"Its CSS support stops short of grid subtleties and you will fight it once — but it is a pip install with no browser binary, paginates deterministically, and runs in a 200 MB image inside a cron job."*

**Cron, not a queue.** *"Fetch yesterday, normalize, recompute, render, once a day… When you need it, it is `pgmq` on the Postgres you already run."*

### The nine refusals (doc 16 §3.4), verbatim

> These cost hours, not days, and each is a class of bug you cannot recover from once real numbers have left the building:
>
> 1. **`NUMERIC` for every money and quantity column. No floats. Ever.** Including in Python: use `decimal.Decimal` at the boundaries and only convert to `float` inside the forecast, where you are doing statistics rather than accounting.
> 2. **A currency column beside every money column, from day one**, even though v0 is USD-only. Doc 05 is right that retrofitting currency into a ledger is a rewrite, and the TRY constraint is a hard product requirement later.
> 3. **Idempotent ingest keyed `(source_id, source_line_id, statement_version)`.** Re-running any window must produce zero new rows and zero cost delta. Restatements insert a new version; nothing ever `UPDATE`s a usage row.
> 4. **`REVOKE UPDATE, DELETE ON usage_line FROM app_rw`.** Append-only enforced by grant.
> 5. **The `EXCLUDE USING gist` constraint on `price_point`.** Twelve lines of DDL that make an entire bug class impossible.
> 6. **The 0.5% reconciliation gate blocks report generation.** Not a warning. The renderer refuses to produce a customer-facing dollar figure if the month's reconciliation is outside tolerance, and prints the delta instead.
> 7. **Immutable `report_run` rows.** A customer will dispute a number four months from now. You must be able to reproduce exactly what you told them, from stored inputs, without re-fetching anything.
> 8. **The two cache-accounting fixtures.** Anthropic's `input_tokens` is *exclusive* of the cache fields; OpenAI's is *inclusive*. Getting this backwards mis-bills by exactly the cache size, which on a 100k-token cached prefix is a three-order-of-magnitude error. Two pinned fixture tests, one per provider, that fail CI on a sign flip. Write them on day 5.
> 9. **No credential in the database, in a log, or in CI (§10).**

### `001_core.sql` — day 1 goes "through `commitment`"

Day 1's scope is the migration file up to and including `commitment`. That is: the four enums, `tenant`, `source`, `commitment`, plus `audit_event`. `usage_line` and `price_point` are day 2.

```sql
-- 001_core.sql  ── Postgres 17
-- Assumes: CREATE ROLE app_rw;  the application connects as app_rw.

CREATE TYPE provider_kind AS ENUM (
  'openai','anthropic','google_vertex','aws_bedrock','azure_foundry','manual_csv');

CREATE TYPE billing_class AS ENUM (
  'input_uncached','input_cache_write_5m','input_cache_write_1h','input_cache_read',
  'output_visible','output_reasoning','embedding_input','image_input',
  'audio_second','tool_call_metered','container_hour');

CREATE TYPE commitment_kind AS ENUM (
  'prepaid_credit','spend_minimum','reserved_throughput',
  'guaranteed_capacity','cloud_commit','priority_tier');

CREATE TYPE rollover_treatment AS ENUM ('forfeit','rollover','partial_rollover','unknown');

CREATE TABLE tenant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  display_name text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- source replaces PRD provider_account + connector_credential.
-- NOTE: secret_name is a POINTER into the platform secret store. Never a value.
CREATE TABLE source (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenant(id),
  provider            provider_kind NOT NULL,
  external_account_id text NOT NULL,
  display_name        text NOT NULL,
  adapter             text NOT NULL,           -- 'anthropic_admin_api', 'azure_cm_export', ...
  secret_name         text,                    -- e.g. 'ANTHROPIC_ADMIN_ACME'. NEVER ciphertext, NEVER plaintext.
  granted_scopes      text[] NOT NULL DEFAULT '{}',
  CONSTRAINT read_only_scopes CHECK (
    NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*'])),
  earliest_available  date,
  last_success_at     timestamptz,
  last_error          jsonb,
  UNIQUE (tenant_id, provider, external_account_id)
);
```

`commitment` DDL is in **Ç3**. `usage_line`, `price_point` (day 2) are in **Ç4**.

### The `audit_event` hash chain (day 1, "impossible to backfill")

Doc 16 §2 rationale: *"Audit chain (`audit_event`) | **In**, day 1 | Forty lines. Impossible to backfill. Closes enterprise deals."*

```sql
CREATE TABLE audit_event (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid,
  actor     text NOT NULL,
  action    text NOT NULL,        -- 'ingest','secret_read','report_generate','commitment_load'
  resource  text NOT NULL,
  detail    jsonb NOT NULL DEFAULT '{}'::jsonb,
  at        timestamptz NOT NULL DEFAULT now(),
  prev_hash text NOT NULL,
  hash      text NOT NULL         -- sha256(prev_hash || canonical_json(row))
);
REVOKE UPDATE, DELETE ON audit_event FROM app_rw;
```

Doc 16 §10 item 7: *"**Append-only, hash-chained `audit_event` from day one.** Every ingest, secret read, report generation and commitment load. Forty lines, impossible to backfill, and it is what closes an enterprise security review."*

The PRD (§2.9) states the same control with a wider column set and an operational requirement doc 16 drops:

> Append-only `audit_event` table: `(tenant_id, actor, action, resource, ip, at, prev_hash, hash)` where `hash = sha256(prev_hash || canonical_json(row))`, producing a tamper-evident chain per tenant. Every credential decrypt, every connector run, every export, every admin impersonation, every forecast recompute. Shipped hourly to object storage with **Object Lock in compliance mode**, retention 5 years (which also satisfies IOSCO P18 at Layer 3). Customer-visible audit view from day one; it closes enterprise deals.

**Conflict:** PRD has an `ip` column and hourly WORM shipping with 5-year retention; doc 16's v0 DDL has neither. Doc 16 is the day-1 cut; the PRD is the month-9 target. Adding `ip` on day 1 is free; the WORM shipping is not in any week-1 list.

### CI configuration — the security scaffolding "you will never come back and do"

Day 1 CI, verbatim from doc 16 §9: **`uv lock --frozen`, GitHub Actions pinned by commit SHA, secret scanning with AI-key patterns.**

The full floor is doc 16 §10 — *"None of these is deferrable, and together they are about a day of work."* The threat model given, verbatim:

> **TeamPCP compromised a Trivy CI pipeline, shipped backdoored LiteLLM 1.82.7 and 1.82.8, and harvested AI provider keys across ~2,488 corporate domains and ~434,000 pipeline runs, exfiltrating ~153 GB. Note the mechanism: the build pipeline was the attack surface.**

The ten floor items:

1. **No customer credential in the database, in any form — not plaintext, not ciphertext.** v0 stores a *name* (`source.secret_name`) pointing at the platform secret store, one secret per source.
2. **No customer credential in any build or CI environment, for any reason, including debugging.** *"This is the rule that would have blunted TeamPCP. CI has no cloud credentials, no production DB access, and an egress allowlist. If you need to debug against real data, do it in a shell on the production machine, not by copying data or keys to your laptop."*
3. **Read-only scope, refused at the boundary if not.** *"Verify at connect by calling a probe endpoint and asserting the returned scope set. The `read_only_scopes` CHECK constraint enforces it a second time so a bad backfill cannot slip past. **Never accept a request-path inference key** — detect the prefix, refuse, and do not store or log the value."*
4. **Nothing sensitive in a log, ever.** *"One formatter with a redaction filter over a deny-list (`sk-`, `sk-ant-`, `AIza`, `gsk_`, `AKIA`, `ASIA`, bearer headers, connection strings). Sentry with `send_default_pii=False` and a `before_send` scrubber. **A CI test that runs the app against a fixture credential and greps the captured logs for it** — that test is what makes the rule real rather than aspirational."*
5. **Hash-pinned dependencies, SHA-pinned CI actions.** *"`uv lock` with integrity hashes, `uv sync --frozen` in CI and in the image, no floating ranges, no runtime `pip install`. Actions referenced by commit SHA, never by tag — a tag is mutable, and that is precisely how supply-chain compromise arrives."*
6. **No production data in any development environment, ever.** *"You will be tempted on day 17."*
7. **Append-only, hash-chained `audit_event` from day one.**
8. **The report URL is the entire authentication perimeter — treat it like a credential.** 32 bytes of entropy, stored hashed, 14-day expiry, one per `report_run`, revocable, rate-limited, `X-Robots-Tag: noindex`.
9. **TLS everywhere, including to the database** (`sslmode=verify-full`).
10. **Sev-1 is any suspected credential exposure.** *"Within one hour: revoke the secret, disable ingest, tell the customer. You cannot rotate their key for them, so write the customer-side rotation runbook before you need it — one page per provider, in the repo."*

**Secret-scanning patterns.** Doc 16 §10 item 4 gives the log-redaction deny-list: `sk-`, `sk-ant-`, `AIza`, `gsk_`, `AKIA`, `ASIA`, bearer headers, connection strings. PRD §2.9 gives the commit-scanning set: *"Secrets scanning on every commit, extended with AI-provider key patterns (`sk-`, `sk-ant-`, `AIza`, `gsk_`)."* The Anthropic admin key prefix is given elsewhere as `sk-ant-admin-…` (PRD §2.2.1).

**Deferred on day 1, with the trigger stated** (doc 16 §10): KMS envelope encryption (trigger: self-serve connect, or tenant #3). RLS policies (trigger: **before tenant #2's data lands**). SSO/SCIM/MFA (first tenant with more than one named user). Penetration test (first *paid* enterprise contract). SOC 2 Type I month 9, Type II report month 16.

**Also day 1 (doc 16 §11):** *"put these in the issue tracker on day 1 with the trigger in the title"* — the 20-row technical debt register. The two flagged as the ones that will actually bite: **#3 RLS** (*"the day tenant #2 arrives you will be busy, and a cross-tenant read ends the company faster than a credential leak"*) and **#14 posted-rate basis**.

**FLAG — not specified by the corpus, you decide:**
- The repo/package name and module layout beyond the paths `T&E/compute/`, `T&E/ingest/` and `rates/*.yaml`, `commitments/<tenant>/*.yaml`.
- The migration runner itself ("a 30-line runner") — no code given.
- Which secret-scanning tool (gitleaks, trufflehog, GitHub native) — only the patterns are specified.
- Python dependency list beyond the named libraries.
- Whether `audit_event.prev_hash` chains globally or per tenant. PRD says *"a tamper-evident chain per tenant"*; doc 16's DDL has a nullable `tenant_id` and one identity sequence, which reads as global. Pick one on day 1 — it is not retrofittable.
- The genesis `prev_hash` value and the canonical-JSON serialisation rules.
- Fly.io region, machine sizes, Neon plan.

---

## Ç2 — The two connectors (OpenAI Admin API, Anthropic Admin API)

### The instruction (doc 14 §2 W1, Ç item 2), verbatim

> **Connector 1: OpenAI Admin API**, scopes `api.usage.read` and `api.costs.read` only. **Connector 2: Anthropic Admin API**, usage and cost endpoints. These two first because they need nothing enabled customer-side — a key is handed over and data arrives. AWS CUR and GCP BigQuery both need customer configuration, and GCP gives **no history before the day the export is switched on.**

Design rule for every connector (PRD §2.2): *"**read-only, least-privilege, scope-verified at connect time, and rejected if it carries write capability.** If a customer hands us a credential that can spend money or mutate resources, we refuse it at the UI and tell them exactly which narrower role to create. This is a product feature, not friction."*

### Scopes, grain, and what each hides (PRD §2.2.1, verbatim rows)

**OpenAI**
- Auth: Admin API key, org-scoped
- Scope (exact): **`api.usage.read`, `api.costs.read` only**
- Mode: Poll
- Latency / grain: Usage buckets hourly/daily by project + model; costs daily
- Exposes: Per-model token counts split into input/cached/output; per-project attribution; cost lines
- Hides: *"**Commitment terms are not in the API.** Minimum-commitment amount, expiry, and Guaranteed Capacity allocations exist only on the Order Form. `reasoning_tokens` are reported in the response body but **not always in the usage aggregate** — must be reconstructed from gateway logs where available."*

**Anthropic**
- Auth: Admin API key (**`sk-ant-admin-…`**)
- Scope (exact): **Usage & Cost Admin endpoints, read-only**
- Mode: Poll
- Latency / grain: Usage by API key / workspace / model, daily granularity; cost report daily
- Exposes: **`input_tokens`, `cache_creation_input_tokens` (5m/1h split), `cache_read_input_tokens`, `output_tokens`**; workspace attribution
- Hides: *"Credit balance and expiry date are **console-only**. Priority Tier commitment terms are contractual. Batch vs standard is inferable from the service tier field where present, otherwise not."*

Doc 16 §4.1 restates both with the customer-side auth cost: **Anthropic — *"Paste an org-scoped Admin key. Five minutes, on the call."*** **OpenAI — *"Paste an org-scoped Admin key with `api.usage.read`, `api.costs.read`. Five minutes."*** And adds for OpenAI: *"Cache-write TTL is not exposed."* For Anthropic: *"Reasoning tokens are not separated from output."*

**FLAG — endpoint paths are not in the corpus.** No document names a URL, path, query parameter, pagination cursor or response schema for either Admin API. The corpus specifies scopes, grain, field names and the record shape only. You will read the provider docs yourself — which is exactly what doc 16 schedules for the day-7 buffer: *"read the Anthropic Admin API docs and write the adapter signature."*

### Polling, backfill, rate limits (PRD §2.2.2), verbatim

> - **Everything is polled.** No provider offers a usage webhook. Do not design for one.
> - **Cadence:** hourly for OpenAI/Anthropic usage; every 4h for AWS CUR (new manifest detection); daily for GCP BigQuery export and Azure exports; every 15 min for gateway log tails. Jitter every schedule by ±10% of the interval to avoid thundering herds against a shared provider tenant.
> - **Backfill on connect:** attempt 400 days, degrade gracefully. OpenAI/Anthropic usage endpoints will paginate; AWS CUR gives whatever is in the bucket; **GCP detailed export gives nothing before the day it was enabled** — so the connect flow must detect this and tell the customer immediately, with the exact console steps to enable it, because the value of the product is proportional to history length.
> - **Rate limits:** every connector runs behind a per-tenant, per-provider token bucket with configured limits, honours `Retry-After` and `x-ratelimit-*` headers, and backs off exponentially with full jitter. A connector that gets 429'd must never retry into the customer's production quota — treat 429 as a hard stop for the window and alert internally, because a measurement product that degrades a customer's production traffic is a dead product.
> - **Restatement:** AWS restates the CUR for up to ~3 days and GCP restates credits. Ingest is therefore **idempotent and versioned**: every ingest run writes rows keyed by `(source_id, source_line_id, statement_version)`, and the normalized layer always reads the highest version. Never `UPDATE` a raw row; insert a new version and let the view pick the winner.

**FLAG — no numeric rate limits are stated** for either provider ("configured limits", honour the headers). Connect-flow SLA is stated once, at PRD §2.10 criterion 1: *"Each completes a connect flow in **≤ 30 minutes**."* Doc 16 §3.2/§9 replaces hourly polling with **cron once a day** at v0: *"Fetch yesterday, normalize, recompute, render, once a day."*

### THE CACHE-ACCOUNTING TRAP

PRD §2.3.1, **Corollary and reconciliation trap**, verbatim:

> Anthropic's `input_tokens` is **exclusive** of cache fields (total input = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`); OpenAI's `input_tokens` is **inclusive** of `cached_tokens` and `cache_write_tokens`. Getting this backwards mis-bills by exactly the cache size — a three-order-of-magnitude error on a 100k-token cached prefix. Every provider adapter ships with a round-trip reconciliation test against a recorded fixture, and CI fails if the adapter's reconstructed cost deviates from the provider's own reported cost by more than **0.5%** on the fixture.

Doc 16 §3.4 item 8, verbatim:

> **The two cache-accounting fixtures.** Anthropic's `input_tokens` is *exclusive* of the cache fields; OpenAI's is *inclusive*. Getting this backwards mis-bills by exactly the cache size, which on a 100k-token cached prefix is a three-order-of-magnitude error. Two pinned fixture tests, one per provider, that fail CI on a sign flip. Write them on day 5.

Doc 16 §9 Day 5, verbatim: *"**The two cache-accounting fixtures** — Anthropic exclusive, OpenAI inclusive — as named failing-then-passing tests."*

Restated as arithmetic:

```
Anthropic  total_input = input_tokens + cache_creation_input_tokens + cache_read_input_tokens
OpenAI     input_uncached = input_tokens − cached_tokens − cache_write_tokens
```

PRD §2.10 criterion 2 makes it a ship gate: *"Anthropic-exclusive and OpenAI-inclusive cache accounting each have a passing round-trip fixture test."*

### The normalization rules — dTok conversion factors

**Stage order (PRD §2.3.2), verbatim:** *"Three stages. Do them in this order and never skip stage 1."*

**Stage 1 — Billing-class decomposition (lossless).** *"Every raw usage line is exploded into one or more rows of `(billing_class, quantity, unit, modifier_set)`. There are exactly eleven billing classes in v1 and the enum is closed:"*

`input_uncached · input_cache_write_5m · input_cache_write_1h · input_cache_read · output_visible · output_reasoning · embedding_input · image_input · audio_second · tool_call_metered · container_hour`

*"with an orthogonal modifier set: `batch ∈ {none, batch}`, `speed ∈ {standard, fast, flex}`, `residency ∈ {default, regional}`, `context_tier ∈ {short, long}`, `rate_basis ∈ {list, committed, promotional}`. This decomposition is the only thing in the system that must be exactly right, because everything downstream is a function of it. It is lossless and reversible: multiplying the decomposition by the applicable `price_point` must reproduce the provider's own charge to within 0.5%."*

**Stage 2 — Reference-tokenizer recount.** `o200k_base`, both counts stored, delta is a first-class metric. **Deferred in v0** (doc 16 §2): *"Requires request/response text, which requires gateway logs, which v0 does not ingest. `qty_reference` stays NULL."*

**Stage 3 — The canonical unit: the dTok.** *"dTok = one normalized token. dTPM = normalized tokens per minute. Layer 0 reports and quotes in **$ per million dTok ($/M dTok)**."* The weight table (PRD §2.3.2, "doc 04's table, reproduced here because the code implements it and must not drift from it"):

| Metered component | dTok |
|---|---|
| Uncached input token, recounted in `o200k_base` | **1.00** |
| Cache read | **0.10** |
| Cache write, 5-minute TTL | **1.25** |
| Cache write, 1-hour TTL | **2.00** |
| Visible output token | **R_out** — grade-specific, frozen at listing: **5.0 (G1, G2), 4.0 (G3), 3.0 (G4)** |
| Reasoning token | **R_out**, counted only up to **ρ = 4.0 ×** visible output; beyond ρ it is metered and reported but does not count against the buyer's draw |
| Any request with context > 200,000 tokens | **×2.00** on all input components of that request |
| Batch / async delivery | **×0.50** |
| Tool-definition system overhead | **1.00**, as uncached input |

*"The weights are **published, versioned methodology parameters** owned by the Grade Committee under the contract spec… never silently changed and never forked by Layer 0."*

**The two stored measures**, verbatim: *"**`dtok_consumed`** — the canonical dTok count, computed exactly as the table above: cache reads at **0.10**. This is what the buyer is charged for… **`dtok_delivered`** — a **Layer-0 diagnostic only**, never a unit of account: the same count with cache reads re-weighted to **1.00**… `dtok_delivered / dtok_consumed` is the **cache efficiency ratio**."*

**The v0 implementation** (doc 16 §6.1) — day 5, methodology `dtok-v0`:

```python
# T&E/compute/dtok.py     methodology: dtok-v0
R_OUT = {"G1": 5.0, "G2": 5.0, "G3": 4.0, "G4": 3.0}

BASE_WEIGHT = {
    "input_uncached":       1.00,
    "input_cache_read":     0.10,   # 1.00 for the *delivered* diagnostic
    "input_cache_write_5m": 1.25,
    "input_cache_write_1h": 2.00,
    "embedding_input":      1.00,
    "tool_call_metered":    1.00,
    # output_visible / output_reasoning use R_OUT[grade]
    # image_input / audio_second / container_hour: no dTok in v0 (see below)
}

def dtok(cls: str, qty: Decimal, grade: str, *,
         batch: bool = False, long_context: bool = False,
         delivered: bool = False) -> Decimal:
    if cls in ("output_visible", "output_reasoning"):
        w = Decimal(str(R_OUT[grade]))
    elif cls == "input_cache_read" and delivered:
        w = Decimal("1.00")                       # diagnostic measure only
    elif cls in BASE_WEIGHT:
        w = Decimal(str(BASE_WEIGHT[cls]))
    else:
        return Decimal(0)                          # unmetered in v0; cost still counts
    v = qty * w
    if long_context and cls.startswith("input"):
        v *= Decimal("2.00")
    if batch:
        v *= Decimal("0.50")
    return v
```

**What v0 simplifies, and the bias direction of each** (doc 16 §6.1) — *"Every one of those is printed in the report's method appendix with its direction. A biased number you have declared the sign of is usable; an undeclared one is not."*

| Simplification | Consequence | Bias |
|---|---|---|
| Grade from a **static YAML map** (~40 models), not measured | A grade dispute is a config change, not a data problem | none, but it is an opinion |
| **No reference-tokenizer recount**; `qty_reference` is NULL | No substitution detection, no cross-tokenizer comparability | none within a provider |
| **Reasoning tokens folded into `output_visible`** where not separable | The ρ = 4.0 cap can never bind | Overstates visible output; understates nothing |
| **Cache-write TTL defaults to 5m (1.25)** where not exposed | Anthropic is exact; everyone else assumes | **Understates** dTok on 1h-cache workloads by up to 60% of that class |
| **`context_tier` always `short`** — daily aggregates cannot resolve per-request context | The ×2 long-context multiplier never fires | **Understates** dTok for long-context traffic, therefore **overstates** $/M dTok |
| **Image / audio / container-hour carry no dTok** | Their cost counts, their dTok does not | **Overstates** $/M dTok on multimodal workloads — print the excluded-cost share |

**Sanity check to internalise**, verbatim: *"With `R_OUT = 5.0`, a model priced at a 5:1 output:input ratio — the modal frontier shape, e.g. $3/$15 per M — yields the *same* $/M dTok regardless of input/output mix. That invariance is why 5.0 is the weight. If your $/M dTok swings wildly with mix on a 5:1 model, you have a bug, not a finding."*

### The canonical row — the one irreversible decision

Doc 16 §5.2 and the last word of the document: *"This plan contains exactly one irreversible decision: the canonical row shape in §5.2, because every connector, the normalizer, the reconciler, the forecast and the report are written against it."*

```csv
occurred_on,provider,account_ref,project_ref,model,billing_class,quantity,unit,cost,currency
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_uncached,48213904,token,144.64,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_cache_read,201884430,token,60.57,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_cache_write_5m,3910228,token,14.66,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,output_visible,9944012,token,149.16,USD
```

```python
class CanonicalRow(BaseModel):
    occurred_on:   date
    provider:      ProviderKind
    account_ref:   str                       # org id / payer id / billing profile
    project_ref:   str | None
    model:         str | None                # provider slug, verbatim
    billing_class: BillingClass | None       # None => unclassified, see §5.3
    quantity:      Decimal
    unit:          Literal["token","second","request","hour","usd"]
    cost:          Decimal
    currency:      constr(min_length=3, max_length=3)
```

*"`billing_class` is the closed eleven-value enum from the PRD. `None` is legal and *load-bearing*: an Azure or GCP export gives you a cost line with no token classification at all, and the honest representation is an unclassified row that the report counts in dollars and excludes from the dTok denominator, with the exclusion printed."*

**Every connector is a function `Provider → Iterable[CanonicalRow]`.** Doc 16 §1.3: *"Every connector in this system, forever, compiles down to the same row shape. Write it once and the second adapter is two days rather than two weeks."*

Adapters shipped in v0, *"each a ~60-line function producing `CanonicalRow`s"*: `anthropic_console_csv` · `anthropic_admin_api` · `openai_usage_export` · `azure_cost_management_export` · `aws_cur_v2` (columns subset, Parquet via pyarrow) · `gcp_billing_export_csv` · `passthrough`.

*"Adapter selection is manual: `T&E ingest --adapter azure_cm --source acme-azure-mca file.csv`. No sniffing, no auto-detect — guessing wrong about which column is cost is exactly the failure you cannot detect downstream."*

### Why these two providers first, not AWS/GCP

Doc 14's reason: *"These two first because they need nothing enabled customer-side — a key is handed over and data arrives. AWS CUR and GCP BigQuery both need customer configuration, and GCP gives no history before the day the export is switched on."*

Doc 16 §4.2 gives five reasons for Anthropic first, *"in order of weight"*:

1. **It is the only provider whose API returns the decomposition dTok actually needs.** *"Anthropic hands you `input_tokens`, `cache_creation_input_tokens` **with the 5-minute / 1-hour split**, `cache_read_input_tokens`, and `output_tokens` as separate fields. Nobody else splits the cache-write TTL, and the 5m/1h distinction is a **1.25 vs 2.00** weight difference in the dTok table — a 60% error on that class. For Anthropic, Stage 1 is a field mapping. For every other provider it is an estimation problem with a `data_quality` flag attached."*
2. **Auth is a paste, not a procurement cycle.** *"Azure billing-profile scope and AWS cross-account roles are conversations with someone not in the room, and a partner who must schedule a second meeting to give you data costs you two weeks. Three weeks does not survive a two-week wait."*
3. **It ships usage *and* cost at the same grain, on the same objects.** *"That is what makes the 0.5% harness buildable on day 6 rather than day 16. AWS and GCP give cost and no tokens; Azure gives cost and tokens in two unrelated systems."*
4. **Commitment structure fits the manual-entry model exactly.** *"Anthropic enterprise deals are Order Form spend minimums plus Priority Tier commitments — both pure `commitment` rows… There is no reservation object you are failing to read, because there is none."*
5. **Concentration.** *"Enterprise LLM API spend splits roughly Anthropic 40% / OpenAI 27% / Google 21%."*

The counter-arguments and why they lose at day 21, verbatim: *"Azure has the only genuine utilization API and the dated 1 February 2027 exchange cliff — the sharpest sales hook in the product — but that value is a Layer 1 restructuring play and its auth cost eats the schedule. OpenAI has Guaranteed Capacity, the only portable non-model-locked instrument in existence, but its API is 80% Anthropic's shape, so it is a two-day job in week 4, and it carries the inclusive-cache trap you would rather meet second. AWS and GCP are file-shaped; the CSV path already covers them."*

**The override**, verbatim: *"Whatever your first design partner is heaviest on wins the *data* question. If they are an Azure shop, you take their Cost Management export as CSV on day 15 and you still build the Anthropic connector in week 2 — because week 2's job is to prove the live-ingest path works end to end, and Anthropic is the cheapest place to prove it."*

And doc 16 §2's one line to argue with: *"If your first partner's spend is 80% Azure, 'Anthropic first' is wrong for *you* — but the fix is not 'build the Azure connector in week 1,' it is **CSV**."*

The deferral costs, verbatim from doc 16 §2:
- **AWS CUR + Bedrock — Week 7+.** *"Parquet, S3 role assumption, 3-day restatements, no token counts without invocation logging. Three days of work for data you can get as a CSV in ten minutes."*
- **Azure Cost Management + PTU — Week 7+.** *"Best commitment data in the market (`ReservationUtilizationSummaries` is the *only* real utilization API anywhere). Worst auth: Entra app registration at billing-profile scope, which is a two-week procurement conversation, not a two-hour build."*
- **GCP Billing export + Vertex — Week 8+.** *"Detailed export is **not backfilled**. A partner who enables it today gives you zero history, and history is the product."*

---

## Ç3 — Commitment-terms entry form

### The instruction (doc 14 §2 W1, Ç item 3), verbatim

> The **commitment-terms entry form**: amount, currency, start, end, rollover treatment, true-up rights, overage rate, model lock, minimum draw, plus Order Form PDF upload and an `unverified` flag. **There is no API for commitment terms at any provider** — this form is permanent, not a stopgap.

Checklist item (doc 14 §8): *"Commitment-terms form + Order Form upload — Ç"*.

### What the corpus says about there being no provider API

PRD §2.2.1, the `Commitment terms` row: auth **"Human-entered, document-attached"**, mode **"UI form + PDF upload"**, exposes *"Amount, currency, start, end, rollover treatment, true-up rights, overage rate, model lock, minimum draw"*, and:

> **There is no API for any commitment's terms at any provider.** This is not a gap we can engineer around. Treat it as first-class structured data entry with an attached source document, versioned, with an "unverified" flag until a human confirms against the Order Form.

Doc 16 §4.3, verbatim:

> **Commitment terms are not available programmatically anywhere, at any provider, in any form.** Amount, start, end, rollover-vs-forfeit, minimum draw, overage rate basis, true-up rights, model lock, termination fee. All of it lives on a PDF Order Form negotiated by procurement.
>
> This is not a temporary gap. Finout's finding is the sharpest statement of it: **no AI vendor discloses whether unused committed capacity rolls over or is forfeited.** Not "no API exposes it" — *no vendor discloses it*. There is nothing to integrate with.
>
> So the design must invert. The stranding forecast's single most sensitive input — `ends_on` and `rollover` — is human-entered, and every architectural decision downstream follows from accepting that rather than fighting it.

Doc 16 §1.4: *"The most important input is not in any API… Not a gap to engineer around; the shape of the problem."*

Also stated per provider in §4.1: Anthropic **"No."** OpenAI **"No."** AWS **"No."** GCP **"No."** Azure **"Partially, and it is the best in the market"** — but *"the terms that matter commercially do not: the **$50,000 rolling-12-month cancellation cap is reservations-wide across the billing profile**, not PTU-specific, and refunds go to the original payment instrument, not out as credit. Neither fact is in any API."*

Non-negotiable downstream rule (PRD §2.2.3): *"**Commitment expiry and rollover treatment** | No estimation. A human reads the Order Form. | `unverified` until confirmed, and the forecast refuses to run on an unverified commitment for reporting purposes (it runs internally with a warning)."*

### The `commitment` table DDL — PRD §2.3.3 (the full, month-9 version)

```sql
-- ============================================================
-- commitment: the contractual obligation. Mostly human-entered,
-- because no provider exposes commitment terms over an API.
-- ============================================================
CREATE TYPE commitment_kind AS ENUM (
  'prepaid_credit',            -- OpenAI/Anthropic/Google credits, 1-yr expiry
  'spend_minimum',             -- enterprise Order Form minimum
  'reserved_throughput',       -- Azure PTU, Bedrock PT, Vertex GSU, OCI DAC
  'guaranteed_capacity',       -- OpenAI GC: portable, not model-locked
  'cloud_commit',              -- AWS EDP / GCP CUD / Azure MACC
  'priority_tier');            -- Anthropic Priority Tier

CREATE TYPE rollover_treatment AS ENUM ('forfeit','rollover','partial_rollover','unknown');

CREATE TABLE commitment (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenant(id),
  provider_account_id   uuid NOT NULL REFERENCES provider_account(id),
  kind                  commitment_kind NOT NULL,
  amount                numeric(20,6) NOT NULL CHECK (amount > 0),
  currency              char(3) NOT NULL,          -- ISO 4217. TRY is a first-class case.
  amount_usd_ref        numeric(20,6) NOT NULL,    -- at fx_rate_date, for cross-tenant rollups
  fx_rate_date          date NOT NULL,
  starts_on             date NOT NULL,
  ends_on               date NOT NULL,
  CONSTRAINT term_ordered CHECK (ends_on > starts_on),
  rollover              rollover_treatment NOT NULL DEFAULT 'unknown',
  model_locked          boolean NOT NULL DEFAULT false,
  locked_models         text[],                     -- populated iff model_locked
  CONSTRAINT lock_consistent CHECK (
    (model_locked AND locked_models IS NOT NULL) OR
    (NOT model_locked AND locked_models IS NULL)),
  min_draw_per_period   numeric(20,6),              -- take-or-pay floor, if any
  overage_rate_basis    text,                       -- 'list' | 'contracted' | 'unknown'
  true_up_right         boolean,                    -- can the customer true up into the tier?
  early_cancel_terms    text,
  -- restructuring optionality, drives Layer 1 playbook selection
  exchangeable          boolean NOT NULL DEFAULT false,   -- Azure reservation exchange
  -- Azure: reservations for savings-plan-supported services purchased before
  -- 2027-02-01 retain exactly ONE final exchange; purchased on/after, none.
  final_exchange_used   boolean NOT NULL DEFAULT false,
  exchange_policy_cliff date,                              -- 2027-02-01 for Azure
  scope_changeable      boolean NOT NULL DEFAULT false,   -- Vertex GSU scope change
  portable              boolean NOT NULL DEFAULT false,   -- OpenAI Guaranteed Capacity
  source_document_uri   text,                        -- object-store ref to the Order Form
  verified_by           uuid REFERENCES app_user(id),
  verified_at           timestamptz,
  data_quality          text NOT NULL DEFAULT 'unverified'
                        CHECK (data_quality IN ('unverified','verified','derived')),
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON commitment (tenant_id, ends_on);
```

### The v0 cut of the same table (doc 16 §7) — this is what day 1 builds

Differences from the PRD version: no `amount_usd_ref` / `fx_rate_date` (no `fx_rate` table in v0, USD only), no `app_user` FK (`verified_by` is `text`), no `lock_consistent` CHECK, no `scope_changeable`, no `final_exchange_used`; adds `termination_fee`, `source_document_sha256`, `clause_refs jsonb`.

```sql
CREATE TABLE commitment (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenant(id),
  source_id           uuid NOT NULL REFERENCES source(id),
  kind                commitment_kind NOT NULL,
  amount              numeric(20,6) NOT NULL CHECK (amount > 0),
  currency            char(3) NOT NULL,
  starts_on           date NOT NULL,
  ends_on             date NOT NULL,
  CONSTRAINT term_ordered CHECK (ends_on > starts_on),
  rollover            rollover_treatment NOT NULL DEFAULT 'unknown',
  model_locked        boolean NOT NULL DEFAULT false,
  locked_models       text[],
  min_draw_per_period numeric(20,6),
  overage_rate_basis  text,                      -- 'list' | 'contracted' | 'unknown'
  true_up_right       boolean,
  termination_fee     numeric(20,6),             -- IAS 37.68 exit-cost cap; null => spread ceiling suppressed
  exchangeable        boolean NOT NULL DEFAULT false,
  exchange_policy_cliff date,                    -- 2027-02-01 for Azure reservations
  portable            boolean NOT NULL DEFAULT false,   -- OpenAI Guaranteed Capacity
  source_document_uri text,
  source_document_sha256 text,
  clause_refs         jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_quality        text NOT NULL DEFAULT 'unverified'
                      CHECK (data_quality IN ('unverified','verified','derived')),
  verified_by         text,
  verified_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON commitment (tenant_id, ends_on);
```

### Every field named in the corpus, with type

From the two DDLs plus doc 14's field list plus the YAML:

| Field | Type | Source / notes |
|---|---|---|
| `id` | `uuid` PK, `gen_random_uuid()` | both |
| `tenant_id` | `uuid` NOT NULL FK | both |
| `provider_account_id` / `source_id` | `uuid` NOT NULL FK | PRD / doc 16 respectively |
| `kind` | `commitment_kind` enum NOT NULL | 6 values, see enum |
| `amount` | `numeric(20,6)` NOT NULL, CHECK > 0 | both |
| `currency` | `char(3)` NOT NULL | ISO 4217. *"TRY is a first-class case."* |
| `amount_usd_ref` | `numeric(20,6)` NOT NULL | PRD only |
| `fx_rate_date` | `date` NOT NULL | PRD only |
| `starts_on` | `date` NOT NULL | both |
| `ends_on` | `date` NOT NULL, CHECK `ends_on > starts_on` | both. Most sensitive forecast input |
| `rollover` | `rollover_treatment` enum NOT NULL DEFAULT `'unknown'` | `forfeit / rollover / partial_rollover / unknown` |
| `model_locked` | `boolean` NOT NULL DEFAULT false | both |
| `locked_models` | `text[]` | PRD adds `lock_consistent` CHECK |
| `min_draw_per_period` | `numeric(20,6)` | *"take-or-pay floor, if any"* |
| `overage_rate_basis` | `text` | `'list' \| 'contracted' \| 'unknown'` |
| `true_up_right` | `boolean` | *"can the customer true up into the tier?"* |
| `early_cancel_terms` | `text` | PRD + YAML; **absent from doc 16 DDL** |
| `termination_fee` | `numeric(20,6)` | doc 16 only. *"IAS 37.68 exit-cost cap; null => spread ceiling suppressed"* |
| `exchangeable` | `boolean` NOT NULL DEFAULT false | Azure reservation exchange |
| `final_exchange_used` | `boolean` NOT NULL DEFAULT false | PRD only |
| `exchange_policy_cliff` | `date` | **`2027-02-01` for Azure** |
| `scope_changeable` | `boolean` NOT NULL DEFAULT false | PRD only — Vertex GSU scope change |
| `portable` | `boolean` NOT NULL DEFAULT false | OpenAI Guaranteed Capacity |
| `source_document_uri` | `text` | object-store ref to the Order Form |
| `source_document_sha256` | `text` | doc 16 only |
| `clause_refs` | `jsonb` NOT NULL DEFAULT `'{}'` | doc 16 only — `{field: {page, quote}}` |
| `data_quality` | `text` NOT NULL DEFAULT `'unverified'`, CHECK in (`unverified`,`verified`,`derived`) | both |
| `verified_by` | `uuid` FK `app_user` (PRD) / `text` (v0) | |
| `verified_at` | `timestamptz` | |
| `created_at` | `timestamptz` NOT NULL DEFAULT `now()` | |
| `parent_commitment_id` | not in either DDL | Named in PRD §2.4 ① as the double-counting fix: *"Resolve with an explicit `parent_commitment_id` and count only leaves in the total"* — **FLAG: referenced but never defined in DDL.** |

### Conflict — form vs YAML file

Doc 14 W1 requires a **form** with PDF upload. Doc 16 §4.4 explicitly replaces it with **one YAML file per commitment**, and argues the point:

> **The artefact: one YAML file per commitment, versioned, with the Order Form attached.**

```yaml
# commitments/acme/anthropic-2026-enterprise.yaml
commitment_id: 9d1f0c6e-...        # stable, generated once
tenant: acme
source: anthropic-org-main
kind: spend_minimum                # prepaid_credit | spend_minimum |
                                   # reserved_throughput | guaranteed_capacity |
                                   # cloud_commit | priority_tier
amount: 2400000.00
currency: USD
starts_on: 2026-04-01
ends_on:   2027-03-31
rollover: forfeit                  # forfeit | rollover | partial_rollover | unknown
model_locked: false
locked_models: null
min_draw_per_period: null
overage_rate_basis: list           # list | contracted | unknown
true_up_right: true
early_cancel_terms: "No termination for convenience. Sec 8.2."
termination_fee_usd: null          # unknown -> spread ceiling suppressed
source_document: s3://te-docs/acme/anthropic-orderform-2026-03-18.pdf
source_document_sha256: 4f2a...
clause_refs:
  ends_on:  {page: 1, quote: "Term: twelve (12) months from the Effective Date"}
  rollover: {page: 2, quote: "Unused Committed Spend shall not carry forward"}
data_quality: verified             # unverified until the customer confirms in writing
verified_by: "deniz@acme.example"
verified_at: 2026-09-15T14:20:00Z
```

> A Pydantic model validates it; `T&E commitment load <file>` upserts it and writes an `audit_event`. That is the entire commitment subsystem in v0 — no form, no upload widget, no PDF parser.
>
> **Why a file rather than a UI form.** Four hours instead of two days. It diffs, so "the term was extended in July" becomes a reviewable change with a date. And it is reviewable *by the customer*: paste it into the call, they read it, they correct it — and `clause_refs` forces you to quote the sentence you read each term out of. A form cannot do that.

Doc 16 §11 logs it as debt #17: *"Commitments in YAML, not a UI | Better for review; four hours vs two days | ~10 tenants"*.

The replacement path, verbatim: *"(1) A web form with document attach and the same `clause_refs` discipline, at ~10 tenants — YAML stops being customer-facing once the customer wants to edit it. (2) LLM-assisted extraction producing a *draft* YAML a human confirms clause by clause, at ~25 tenants — draft, never authoritative, `data_quality` stays `unverified` until a person signs off. (3) Never fully automatic: the PRD's rule that the forecast refuses to run on an unverified commitment survives all three stages."*

**The intake ritual** (the thing the form serves), verbatim: *"Ninety minutes with the design partner. Screen-share their Order Forms. Fill the YAML live, reading each clause aloud and pasting the quote. Anything you cannot find in the document gets `unknown`, not a guess. At the end, they confirm the set in writing, and that confirmation *is* PRD §2.10's acceptance criterion 12."*

**One structural consequence, build it in now**, verbatim: *"Every attested rate entered during an intake is an `observed_bilateral` row for `market_reference` — a real arm's-length contracted price for a real grade in a real region. It is the seed of the index (§6.3), it costs one INSERT inside a workflow you are already running, and there is no way to accumulate it retroactively."*

**FLAG — decide this yourself:** whether Friday's deliverable is doc 14's form or doc 16's YAML + `T&E commitment load`. Doc 16's version is four hours and doc 14's is two days, on a week where the two live connectors also have to ship. If you take the YAML path, doc 14's Friday checkbox ("Commitment-terms form + Order Form upload") needs restating as "commitment intake path + Order Form attach", and `source_document_uri` needs somewhere to put the PDF — the corpus names `s3://te-docs/...` in the YAML example but no object store is in the v0 stack table.

---

## Ç4 — Ingest idempotency

### The instruction (doc 14 §2 W1, Ç item 4), verbatim

> Ingest idempotency from day one — rows keyed `(source_id, source_line_id, statement_version)`, never `UPDATE` a raw row. AWS restates for three days, GCP restates credits; retrofitting means re-ingesting everything.

### The exact natural key

**`(source_id, source_line_id, statement_version)`** — stated identically in doc 14 W1 item 4, doc 16 §3.4 item 3, and PRD §2.2.2.

As implemented, the unique index carries the tenant and the billing class as well, because `usage_line` is one row per (source line × billing class):

```sql
CREATE UNIQUE INDEX usage_line_idem
  ON usage_line (tenant_id, source_id, source_line_id, statement_version, class);
```

The PRD's raw-layer equivalent (pre-decomposition, so no `class`):

```sql
CREATE UNIQUE INDEX usage_event_idem
  ON usage_event (tenant_id, provider_account_id, source_line_id, statement_version);
```

### The never-UPDATE rule and `statement_version` handling

PRD §2.2.2, verbatim: *"**Restatement:** AWS restates the CUR for up to ~3 days and GCP restates credits. Ingest is therefore **idempotent and versioned**: every ingest run writes rows keyed by `(source_id, source_line_id, statement_version)`, and the normalized layer always reads the highest version. Never `UPDATE` a raw row; insert a new version and let the view pick the winner."*

PRD `usage_event` table comment, verbatim: *"raw, immutable, append-only, versioned. Partitioned monthly. **Never UPDATE. Restatements insert a new statement_version and the normalizer takes MAX.**"*

Doc 16 §3.4 item 3, verbatim: *"**Idempotent ingest keyed `(source_id, source_line_id, statement_version)`.** Re-running any window must produce zero new rows and zero cost delta. Restatements insert a new version; nothing ever `UPDATE`s a usage row."*

Enforced by grant, not convention (doc 16 §3.4 item 4): **`REVOKE UPDATE, DELETE ON usage_line FROM app_rw`**. PRD equivalent: `REVOKE UPDATE, DELETE ON usage_event FROM app_rw; -- append-only, enforced by grant`.

Default is `statement_version int NOT NULL DEFAULT 1` in both schemas.

### The DDL — `usage_line` (doc 16 §7, day 2)

```sql
-- usage_line MERGES the PRD's usage_event + normalized_usage.
-- One row per (source line, billing class). Append-only, versioned, idempotent.
CREATE TABLE usage_line (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id         uuid NOT NULL REFERENCES tenant(id),
  source_id         uuid NOT NULL REFERENCES source(id),
  commitment_id     uuid REFERENCES commitment(id),      -- null = on-demand
  source_line_id    text NOT NULL,
  statement_version int  NOT NULL DEFAULT 1,
  occurred_on       date NOT NULL,
  model_slug        text,
  grade             text,                                 -- from the static map, at ingest time
  project_ref       text,
  class             billing_class,                        -- null = unclassified cost line
  qty               numeric(20,4) NOT NULL DEFAULT 0,
  batch_flag        boolean NOT NULL DEFAULT false,
  context_tier      text NOT NULL DEFAULT 'short',
  rate_basis        text NOT NULL DEFAULT 'list',          -- 'list' | 'committed' | 'promotional'
  price_point_id    uuid REFERENCES price_point(id),
  cost              numeric(20,6) NOT NULL,
  currency          char(3) NOT NULL,
  dtok_consumed     numeric(20,8) NOT NULL DEFAULT 0,      -- unit of account
  dtok_delivered    numeric(20,8) NOT NULL DEFAULT 0,      -- diagnostic only
  dtok_method       text NOT NULL DEFAULT 'dtok-v0',
  data_quality      text NOT NULL
                    CHECK (data_quality IN ('measured','derived','estimated','unmeasurable')),
  raw               jsonb,
  ingested_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usage_line_idem
  ON usage_line (tenant_id, source_id, source_line_id, statement_version, class);
CREATE INDEX ON usage_line (tenant_id, commitment_id, occurred_on);
REVOKE UPDATE, DELETE ON usage_line FROM app_rw;
```

Day 2 also builds `price_point` with the `EXCLUDE` constraint (doc 16 §7):

```sql
CREATE TABLE price_point (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider       provider_kind NOT NULL,
  model_snapshot text NOT NULL,
  class          billing_class NOT NULL,
  batch_flag     boolean NOT NULL DEFAULT false,
  context_tier   text NOT NULL DEFAULT 'short',
  region         text NOT NULL DEFAULT 'global',
  rate_basis     text NOT NULL DEFAULT 'list',
  tenant_id      uuid REFERENCES tenant(id),      -- non-null only for a contracted rate
  unit           text NOT NULL DEFAULT 'per_million_tokens',
  rate           numeric(20,10) NOT NULL CHECK (rate >= 0),
  currency       char(3) NOT NULL DEFAULT 'USD',
  effective_from timestamptz NOT NULL,
  effective_to   timestamptz,
  source_uri     text NOT NULL,
  EXCLUDE USING gist (
    provider WITH =, model_snapshot WITH =, class WITH =, batch_flag WITH =,
    context_tier WITH =, region WITH =, rate_basis WITH =,
    coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    tstzrange(effective_from, effective_to) WITH &&)
);
```

*"The `EXCLUDE USING gist` constraint is doing real work: it makes overlapping rate windows for the same SKU **impossible at the database level**. A pricing bug that would otherwise silently double-count becomes a failed insert."* (PRD §2.3.3)

### The chaos test that proves it

PRD §2.10, acceptance criterion 3, verbatim:

> **Idempotency.** Re-running any ingest window produces zero new `normalized_usage` rows and zero cost delta. Restatements are absorbed via `statement_version` with no double-count. **Proven by a chaos test that replays a month three times with injected duplicates and restatements.**

The day-3 CI-asserted form (doc 16 §5.3, validation check 7): *"**Idempotency:** re-load produces 0 new rows, 0 cost delta | **Hard**, asserted in CI"*.

### The day-3 validation gate — checks 1–7 (doc 16 §5.3)

*"Run in order; the first hard failure stops the load and prints a report."* Day 3 builds checks 1–7; checks 8–10 arrive with the price points and the reconciliation harness.

| # | Check | Soft / Hard |
|---|---|---|
| 1 | Header matches the adapter's expected schema exactly | **Hard** |
| 2 | Every `occurred_on` parses; no future dates; timezone convention declared per adapter | **Hard** |
| 3 | One currency per file | **Hard** — mixed currency means you were handed two accounts |
| 4 | `cost` and `quantity` parse as `Decimal`; negatives allowed (credits) but counted and reported separately | **Hard** on parse, soft on sign |
| 5 | Date coverage is contiguous; gaps enumerated by date range | **Soft**, but printed on the report's completeness line |
| 6 | Duplicate natural keys within the file | **Hard** |
| 7 | Idempotency: re-load produces 0 new rows, 0 cost delta | **Hard**, asserted in CI |
| 8 | `model` resolves to a `price_point` for ≥90% of classified cost | **Soft** below 90%, **hard** below 60% |
| 9 | Classified share: `billing_class IS NOT NULL` for ≥60% of cost | **Soft** — below 60% the dTok figures are `derived` and the report says so |
| 10 | **Month-total reconciliation** vs the customer's stated invoice total: ≤0.5% pass, ≤2% warn, >2% **block report generation** | **Hard at the report boundary** |

*"Check 10 is the one that matters, and the one that fails on day 17 for reasons that are never the code: tax lines, invoice-level credits, a second account nobody mentioned, a month boundary in the wrong timezone."*

**FLAG — not specified:** how `source_line_id` is derived for each adapter. The providers' usage aggregates are buckets, not line-item records with stable IDs; the corpus calls it *"provider's own line/bucket identifier"* and never says what to use when the provider gives none. This is a day-3 decision that the natural key depends on entirely, and getting it wrong makes idempotency untestable. Likewise: what happens on a *lower* `statement_version` arriving late (the rule is "normalizer takes MAX", but nothing says whether to reject the insert), and whether the "view that picks the winner" exists as a real Postgres view in v0 — doc 16's flat `usage_line` has no such view defined.

---

## Ç5 — Marketing-constraints CI lint

### The instruction (doc 14 §2 W1, Ç item 5), verbatim

> **The marketing-constraints lint rule in CI.** String denylist over every user-facing surface: `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require`. Build fails on match. Two hours, and the cheapest legal artefact the company will own.

The rule of record for scheduling (doc 16 §2): *"Marketing-copy lint (`05-prd.md` §0.3 allowlist) | **In**, week 1 — a two-hour job and a W1 item in `14-yc-roadmap.md`; this document previously said day 13."* (Doc 16 §9's day 13 entry is superseded on this point.)

### Why (PRD §0.3), verbatim

> Howey is lost on marketing copy, not on structure (*Munchee*). The product therefore ships with a **binding string allowlist** enforced in CI: any user-facing surface containing "lock in today's price," "appreciate," "returns," "investment," "yield," or "guaranteed savings" fails the build. This is a lint rule in the repo, owned by engineering, not a slide owned by growth.

Doc 07 §7.3's rationale: *"There is a four-part US test for whether something is a security. Three parts are satisfied by almost any commercial arrangement. The fourth is whether the buyer's profit comes from *our* efforts… **The moment our marketing says a buyer will make money because of something T&E does, we have written the government's case for them, in our words, on our website.** That is how the SEC won *Munchee*: the structure was arguably fine and the copy convicted them."*

### The consolidated denylist — all sources, de-duplicated

Merged from PRD §0.3, doc 07 §7.3, doc 17 §8.1, doc 14 W1 item 5, and doc 16 §6.3/§9.

**Group A — securities/Howey risk (PRD §0.3 core six + doc 07 §7.3)**

| # | Banned string | Source |
|---|---|---|
| 1 | `lock in today's price` — and the substring `lock in` | PRD §0.3, doc 07 §7.3, doc 14 (`lock in`), doc 16 §6.3 |
| 2 | `appreciate` / `your credits appreciate` | PRD §0.3, doc 07 §7.3, doc 14 |
| 3 | `returns` | PRD §0.3, doc 07 §7.3, doc 14 |
| 4 | `investment` | PRD §0.3, doc 14 |
| 5 | `yield` | PRD §0.3, doc 07 §7.3, doc 14 |
| 6 | `guaranteed savings` | PRD §0.3, doc 16 §6.3 |
| 7 | `ROI on your credits` | doc 07 §7.3 |
| 8 | `traders on T&E made X%` | doc 07 §7.3, doc 17 §8.1 |
| 9 | `asset class` | doc 07 §7.3 |
| 10 | `portfolio` | doc 07 §7.3 |
| 11 | `position value` | doc 07 §7.3 |

**Group B — accounting-compulsion claims**

| # | Banned string | Source |
|---|---|---|
| 12 | `your auditor will require this` — and the substring `auditor will require` | doc 07 §7.3, doc 14 |
| 13 | `your auditor requires` | doc 16 §6.3 |
| 14 | `provision` | doc 16 §6.3 |
| 15 | `onerous` | doc 16 §6.3 |

**Group C — savings/price-led claims**

| # | Banned string | Source |
|---|---|---|
| 16 | `save 30–70%` and **any savings percentage** — and the substring `save 30` | doc 07 §7.3, doc 14, doc 17 §9 |
| 17 | `savings` | doc 17 §8.1 |
| 18 | `cheap` | doc 17 §8.1 |
| 19 | `discount` | doc 17 §8.1 |
| 20 | `% off` | doc 17 §8.1 |
| 21 | `wholesale` | doc 17 §8.1 |
| 22 | `bulk` | doc 17 §8.1 |
| 23 | `arbitrage` | doc 17 §8.1 |
| 24 | `spread capture` | doc 17 §8.1 |

**Group D — grey-market / relay register (doc 17 §8.1)**

| # | Banned string |
|---|---|
| 25 | `credits` — as something T&E touches: buys, sells, brokers, moves, holds, resells, transfers |
| 26 | `marketplace` |
| 27 | `exchange` — as a **common noun** (see carve-out) |
| 28 | `secondary market` |
| 29 | `second-hand` |
| 30 | `resale` |
| 31 | `surplus` |
| 32 | `excess capacity` |
| 33 | `unused API credits` |
| 34 | `expiring credits` |
| 35 | `startup credits` |
| 36 | `guaranteed` |
| 37 | `risk-free` |
| 38 | `instant` |
| 39 | `no KYC` |
| 40 | `anonymous` |
| 41 | `we buy / resell credits` (doc 07 §7.3) |

**Group E — dealer/principal language (doc 07 §7.3)**

| # | Banned string |
|---|---|
| 42 | `we'll quote you a price` — on any RFQ, ever |
| 43 | `our price is X` |

### The one carve-out, and it is exact (doc 17 §8.1), verbatim

> **Carve-out, and it is the only one:** the platform name **Exchange of AI**, the entity name **T&E (Token and Exchange)**, and the domains `exchangeof.ai` / `exchangeofai.com` are exempt from the "exchange" ban wherever they appear **as an identifier**: letterhead, signature block, email addresses, the site, the product, the report cover, the docket filing, the entity name in any contract… **The exemption is exact and it is now the most-tested rule in this table: "Exchange of AI" is a proper noun, never a description.** Permitted: *"Exchange of AI measures your committed capacity."* Forbidden: *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* **The CI lint therefore allows the exact string `Exchange of AI` and still rejects `exchange` as a common noun** — a capitalised proper noun is a different token from a lowercase one, and the rule is enforceable precisely because of that.

Without the carve-out, *"the week-1 letterhead fails its own denylist."*

### The replacement language (doc 07 §7.3 "Say instead", doc 17 §8.2)

| Never | Say instead |
|---|---|
| "Lock in today's price" | "Contract a specified capability grade for a specified delivery window" |
| "Your credits appreciate" | "Capacity you already paid for either gets used or expires" |
| "Returns," "yield," "ROI on your credits," "traders on T&E made X%" | "Value recovered against a documented counterfactual" |
| "Investment," "asset class," "portfolio," "position value" | "Commitment," "contracted capacity," "exposure" |
| "We buy / resell credits" | "We measure, restructure and reallocate commitments; where capacity clears, the provider delivers to the buyer under the buyer's own agreement" |
| "Save 30–70%" or any savings percentage | Nothing. Show the customer's own number, from their own data, with the method attached. |
| "We'll quote you a price" / "our price is X" | "We will put your RFQ to the panel and route the quotes back." T&E is a **broker and never a dealer** |
| "Your auditor will require this" | "When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one." |

Doc 17 §8.2's four sentences, *"used verbatim, everywhere"*:
- *"We read your own billing data, read-only, and tell you what you committed to and what expires."*
- *"No credits move. No keys move. We never hold your money and we are never in the payment chain."*
- *"Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."*
- *"We measure, we publish the method, and we name what we cannot measure."*

### Surfaces it must run over

- PRD §0.3: **"any user-facing surface"**.
- Doc 14 W1: **"every user-facing surface"**.
- Doc 17 §8.1: **"any public copy"** — and *"They belong in the CI lint denylist alongside the existing strings."*
- Doc 07 §7.3: **"Forbidden in every channel, including a WhatsApp message to a friendly customer."** — this is the signed policy's scope, wider than what CI can reach.
- Doc 14 W4 (site): *"Every word passes the lint rule. No savings percentage anywhere on the page, ever."*
- Doc 17 §5 W4: *"Every word passes the `07-go-to-market.md` §7.3 lint rule."*
- The v0 product surfaces that exist by week 1–2: the Jinja2 report template (all ten blocks), the PDF, the CSV export, the JSON, the CLI help text, and the one-page site.

### What the build does on match

**Fails.** PRD §0.3: *"fails the build."* Doc 14: *"Build fails on match."* No warning mode, no allowance, no soft tier is described anywhere in the corpus.

**Companion artefact, same week (CF-owned, doc 14 W1 CF item 4):** *"Write and sign the marketing-constraints policy. One page, both signatures, dated, binding on every channel including private messages. Text is in `07-go-to-market.md` §7.3; do not improve it."*

**FLAG — you decide:** case-sensitivity rules beyond the `Exchange of AI` carve-out; whether the lint is substring or word-boundary matching (`returns` as substring would match `it returns a Decimal` in a docstring, and `provision` would match `provisioned throughput` — a term the corpus itself uses repeatedly for Bedrock Provisioned Throughput); which file globs are "user-facing"; whether Group D's broad nouns apply to code identifiers and comments or only to rendered prose. The corpus states the strings and the outcome, never the matcher.

---

## Ç6 — The CFTC docket read

### The instruction (doc 14 §2 W1, Ç item 6), verbatim

> Read **Docket CFTC-2026-1850 (91 FR 54259)** end to end, all 23 questions. Mark the twelve that can be answered with data T&E will actually hold by 9 October — the drafted letter in `11-cftc-comment-letter.md` answers 1(a), 1(c), 1(e), 1(f), 1(g), 2(a), 2(b), 2(d), 2(f), 2(g), 3(c) and 3(d), and takes no position on 4(a)–(b). Answer nothing else.

**Conflict:** doc 14 §8's one-page checklist for the same week says *"All 23 CFTC questions read; 5–7 selected — Ç"*. The §2 body says twelve, and names them. The named twelve match the drafted letter's actual section headings. Treat the §8 checkbox as stale.

### Docket identifiers, verbatim (doc 11 header)

- **Subject proceeding:** CFTC Release **9286-26** (19 Aug 2026), *Request for Comment on the Listing of Compute Derivatives Contracts*
- **Federal Register cite:** **91 FR 54259** (21 August 2026)
- **Docket:** **CFTC-2026-1850**
- **RIN:** **3038-AF77**
- **Document identifier:** **CFTC-2026-1850-0001**
- **Comments due:** **20 October 2026** — *"The DATES paragraph is unqualified — it is a receipt deadline, not a postmark deadline."*
- Target filing date: **13 October 2026 (Tuesday)** — *"four clear business days of margin (Wed 14, Thu 15, Fri 16, Mon 19)."*

Primary sources named as retrieved and read in full: the CFTC press release (`cftc.gov/PressRoom/PressReleases/9286-26`), the FR notice page (`federalregister.gov/documents/2026/08/21/2026-17163/...`), and the full FR text (`.../full_text/text/2026/08/21/2026-17163.txt`).

### The count of lettered questions and their structure

**23 lettered questions in four sections.** Verbatim from doc 11's research note, including its own correction:

> **Correction to `../research/00-digest.md` §G and `03-legal-and-regulatory-playbook.md` §9.** Both previously said "eighteen questions." That was wrong… The notice contains **23 lettered questions in four sections** — 1(a)–(g) = 7, 2(a)–(i) = 9, 3(a)–(e) = 5, 4(a)–(b) = 2:

| Section | Heading | Questions |
|---|---|---|
| 1 | Compute Cash Markets: Size, Liquidity, and Other Considerations | 1(a) – 1(g) — **7** |
| 2 | Market Oversight and Susceptibility to Manipulation | 2(a) – 2(i) — **9** |
| 3 | Customer Protection of Market Participants | 3(a) – 3(e) — **5** |
| 4 | Perpetual Compute Futures | 4(a) – 4(b) — **2** |

**Sub-part structure**, verbatim: *"Several questions carry multiple sub-parts inside a single letter — **1(e) alone enumerates five characteristics (i)–(v)** — so the *number of distinct things asked* is closer to **fifty**."*

The one question whose sub-parts are enumerated in the corpus is **1(e)**: *"(i) storability, (ii) public transaction record and its coverage, (iii) producer count and concentration, (iv) fungibility across producers and necessary grade adjustments, (v) existence of a price reporting agency or enforced standardized methodology."*

**FLAG — the corpus does not give a per-question sub-part count for the other 22.** It gives the total ("closer to fifty"), the four section counts, and 1(e)'s five. The one-line summaries of all 23 in doc 11's Appendix each bundle several clauses, but they are not enumerated as lettered or roman sub-parts. If a per-question sub-part table is needed, it has to come from the FR text itself, not from these documents.

Plus a fifth, unnumbered section — **§III General**, verbatim: *"The Commission requests comment on all aspects and 'particularly encourages commenters to provide empirical and data-driven input.' That sentence is the brief for Part 3."*

### Exactly which questions the drafted letter answers vs takes no position on

From the letter's own section headings (doc 11 Part 3):

| Letter section | Questions answered |
|---|---|
| **III. Compute cash markets** | **1(a), 1(c), 1(e), 1(f), 1(g)** |
| **IV. Market oversight and manipulation** | **2(a), 2(b), 2(d), 2(f), 2(g)** |
| **V. Customer protection** | **3(c), 3(d)** |
| **No position** | *"We take no position on questions 4(a)–(b)."* (verbatim closing line of section V) |

**Answered: 12.** 1(a), 1(c), 1(e), 1(f), 1(g), 2(a), 2(b), 2(d), 2(f), 2(g), 3(c), 3(d).
**Explicit no position: 2.** 4(a), 4(b).
**Not addressed at all: 9.** 1(b), 1(d), 2(c), 2(e), 2(h), 2(i), 3(a), 3(b), 3(e).

**FLAG — one inconsistency inside doc 11.** Section III's heading lists five questions, but its deliverable-supply paragraph is captioned *"Deliverable supply (1(g), 2(h))"* — so the letter substantively addresses **2(h)** while not listing it in any heading, and doc 14's twelve-item list omits it. Decide before filing whether 2(h) is claimed or dropped.

Also worth noting for the read: doc 11 flags **2(g)** as the question aimed directly at Layer 3 — *"Is there a cash price series for compute cash markets that could serve as a reference price that satisfies those criteria?... What steps should the Commission take, if any, if no such cash price series is available?"* — and **1(f)** as *"in substance, our thesis"*.

**Two things the primary text gave that the summaries did not**, verbatim:

> - **Question 1(a) asks for a specific taxonomy we should adopt in our own language:** *"please distinguish between on-demand, spot, reserved, committed purchase modes, and state for each the volume transacted, the number of distinct counterparties transacting, and whether any transaction price is published."* That is the Commission telling the industry how it wants compute cash markets described. Use its words.
> - **Question 1(f)…** *"How should the Commission consider whether the parties best positioned to influence the reference price are the same parties that supply capacity or contribute transactions or posted rates from which price is computed?"* The Commission has already framed the conflict. We do not need to argue it — only to evidence it and propose the remedy.

### Week-1 scope boundary

Week 1's Ç item is **read + mark only**. The letter is not week-1 engineering work. Doc 16 §12's calendar warning, verbatim: *"The CFTC comment deadline for docket CFTC-2026-1850 is **20 October 2026**. That letter is not engineering work, but it competes for the only scarce resource in this plan, which is the founder's attention, and it is described in doc 01 as the highest-leverage free action available. Block the week of 13 October — **roadmap week 7, not week 8** — for it now, and let the demo slip rather than the filing."*

The only week-1 CFTC action with a hard dependency is CF's: *"Put the CFTC letter's signing-entity question to Turkish counsel on Monday. It is a week-1 question because it has a week-7 deadline."* And: *"**Now — 1 Sept** | Engage US derivatives counsel for a defined-scope review of this letter. Small scope, fixed fee. Confirm they can turn a review in five business days in early October."*

Week 1's failure signal on this track (doc 14): *"**no US firm will commit to an early-October turnaround.** Solve it this week or the week-7 filing is already at risk."*

---

## Acceptance criteria from PRD §2.10 that bear on week-1 work

§2.10 is the **Layer 0 v1** gate — *"Ship when all of these hold, not before"* — i.e. month 9, not week 1. Of the thirteen, these four constrain what week 1 builds:

**Criterion 1 — Connectors** (partially in scope: OpenAI + Anthropic only)
> Connectors. OpenAI, Anthropic, AWS (CUR + Bedrock), Azure (Cost Management + Foundry), GCP (Billing export + Vertex), plus LiteLLM and OpenRouter log import, plus CSV. Each completes a connect flow in **≤ 30 minutes** with published step-by-step scoping instructions, and refuses over-scoped credentials.

**Criterion 2 — Reconciliation** (the cache fixtures are day 5; the monthly job is day 6)
> Reconciliation. For each connector, the sum of `normalized_usage.cost` over any calendar month is within **0.5%** of the provider's own reported cost for that month, verified nightly by an automated job that opens a ticket on breach. Anthropic-exclusive and OpenAI-inclusive cache accounting each have a passing round-trip fixture test.

**Criterion 3 — Idempotency** (day 3, fully in scope)
> Idempotency. Re-running any ingest window produces zero new `normalized_usage` rows and zero cost delta. Restatements are absorbed via `statement_version` with no double-count. Proven by a chaos test that replays a month three times with injected duplicates and restatements.

**Criterion 10 — Security** (partially: the log scan is day-1 CI; RLS is deferred to week 4)
> Security. No plaintext credential anywhere outside connector-runner process memory (verified by a memory-and-log scan in CI). RLS proven by a test that attempts cross-tenant reads with a valid session and fails closed. Audit chain verifies end to end. Pen test findings at high or above: zero open.

Two more that week-1 decisions bind without week 1 satisfying them:

**Criterion 7** — *"Copy review confirms **no surface anywhere asserts auditor compulsion or labels a spread a 'provision.'**"* — this is what the Ç5 lint mechanises.

**Criterion 12** — *"Three paying tenants, each with ≥ $500k of annual AI spend connected, each having confirmed in writing that the committed-spend total matches their own records."* — doc 16 §4.4 and day 21 both identify the intake ritual's written confirmation as this criterion's unit.

**Criterion 13** (`fmt-v0`, golden-file test under `LC_ALL=tr_TR.UTF-8`) is **day 11**, not week 1 — but doc 16 §9 day 11 warns it must land *"before the first rendered figure… because retrofitting a formatter means re-reading every template you have written."* If any figure gets rendered for a human in week 1, that ordering is already broken.

---

## Consolidated FLAG list — decisions the corpus leaves to him

1. **Form vs YAML** for commitment intake (doc 14 vs doc 16 §4.4). Four hours vs two days, in the week both connectors ship.
2. **`source_line_id` derivation** per adapter, when the provider returns aggregate buckets with no stable line ID. The entire natural key rests on it.
3. **`audit_event` chain scope** — global vs per-tenant; genesis `prev_hash`; canonical-JSON rules. Not retrofittable.
4. **Lint matcher semantics** — substring vs word boundary, case handling beyond the `Exchange of AI` carve-out, which file globs count as user-facing. Note `provision` collides with "Provisioned Throughput" and `returns` collides with ordinary code prose.
5. **Repo layout, migration runner code, secret-scanner choice, Fly region/machine sizing, Neon plan** — none specified.
6. **Object storage for `source_document_uri`** — the YAML example uses `s3://te-docs/...` but no object store appears in doc 16's stack table.
7. **`parent_commitment_id`** — required by PRD §2.4 ① to avoid double-counting a Bedrock PT inside an AWS EDP, defined in no DDL.
8. **Provider API endpoint paths, pagination, response schemas, and numeric rate limits** — the corpus gives scopes, grain and field names only.
9. **Whether day 1 adopts the PRD's `ip` column and WORM audit shipping**, or doc 16's leaner v0 chain.
10. **Whether 2(h) is claimed in the CFTC letter** — the heading list says no, the body says yes.
11. **The day-4 collision**: doc 16 spends day 4 on CSV adapters; doc 14 requires both live Admin API connectors by Friday. Both cannot have day 4.
12. **Who does the CF column** if there is no second founder.agentId: a8ad4d554e342d21e (use SendMessage with to: 'a8ad4d554e342d21e', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 180574
tool_uses: 29
duration_ms: 440787</usage>
