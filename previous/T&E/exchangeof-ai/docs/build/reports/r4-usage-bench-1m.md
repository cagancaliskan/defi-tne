# Usage-line benchmark

Debt-register row 6 (Round 4 · Part 2, lane L-BENCH). Script: `scripts/bench-usage.ts`. Rows in the busiest tenant: **1,000,000**.

## Verdict

**Partition: the slowest page read (sources) has p95 20.93 s, not under 1.50 s. Monthly range partitions on occurred_on.**

The rule (PART2-PLAN row 6): the slowest customer page read has p95 under 1.50 s -> no partitioning; otherwise monthly range partitions on `occurred_on`. Pages decide it; the nightly jobs and the upload chunk are timed below and do not.

## Setup

|  |  |
| --- | --- |
| Database | `exchangeof_ai_bench` (local; PostgreSQL 17.11) |
| Rows | 1,000,000 in the busiest tenant, 1,020,000 in the table (20,000 in 4 small tenants) |
| Shape | 365 days up to 2026-10-12, 6 provider accounts, 40 models, 25 teams, 200 projects, 60 workloads; every 34th row restates the one before it (version 2) |
| Load | 1,020,000 rows in 45.4 s (22,476 rows/s), server-side, 250,000 per statement |
| Size | table 205 MiB, indexes 182 MiB, together 387 MiB |
| Method | each read in its own transaction as `app_tenant` with the app.* GUCs (the `withSession` four lines), 1 warm-up run(s) discarded, then 20 timed runs; p95 is the nearest rank (the 2nd slowest of 20) |
| Node process | peak resident 707 MiB |

## Customer page reads (these decide)

| Read | What it is | First run | p50 | p95 | Max | Source |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `price` | Prices page (priceView): four aggregates over the last 90 days | 10.63 s | 10.35 s | 10.47 s **over** | 10.67 s | `lib/queries/register/views.ts:273-278` |
| `spend` | Spend page (spendView): the team table plus the attribution arithmetic | 6.28 s | 6.13 s | 6.28 s **over** | 6.31 s | `lib/queries/register/spend.ts:145 + views.ts:189` |
| `spend_group` | Spend page, one group's sheet (spendGroup): self, all, split | 6.73 s | 6.68 s | 6.79 s **over** | 6.82 s | `lib/queries/register/spend.ts:186-189` |
| `sources` | Sources page: each account's 30-day completeness and share of spend (two lateral reads per account) | 21.00 s | 20.78 s | 20.93 s **over** | 21.01 s | `lib/queries/register/sources.ts:106-118` |
| `governance` | Attribution rules page: the twenty largest unmapped projects in 90 days | 2.13 s | 2.18 s | 2.24 s **over** | 2.24 s | `lib/queries/register/governance.ts:183-187` |
| `report` | Report generation: coverage window over ALL history, gap islands, committed share | 13.77 s | 13.72 s | 13.87 s **over** | 13.87 s | `lib/report/generate.ts:152-166 + 255-262` |

## Nightly and weekly jobs (reported, not deciding)

| Read | What it is | First run | p50 | p95 | Max | Source |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `alerts_run_rate` | Alerts job (per tenant): seven-day run rate per account | 1.80 s | 1.93 s | 2.04 s | 2.07 s | `lib/jobs/alerts.ts:70-73` |
| `alerts_share` | Alerts job: thirty-day share of spend per account, and per model | 4.62 s | 4.53 s | 4.65 s | 4.67 s | `lib/jobs/alerts.ts:113-116 + 146-148` |
| `alerts_substitution` | Alerts job: tokenizer drift and served-provider divergence per model, seven days | 1.83 s | 1.93 s | 2.03 s | 2.03 s | `lib/jobs/alerts.ts:132-137` |
| `digest` | Monday digest (per tenant): this week and last week, cache-read movers | 4.06 s | 4.05 s | 4.18 s | 4.19 s | `lib/jobs/digest.ts:66-87` |
| `nightly_usage_agg` | Nightly register job (per tenant): every day x account x model x project, ALL history | 9.87 s | 9.14 s | 9.85 s | 10.02 s | `lib/jobs/register.ts:377-383` |
| `refresh_consumption_path` | REFRESH MATERIALIZED VIEW register.mv_consumption_path (all tenants) | 3.68 s | 2.99 s | 3.06 s | 3.20 s | `db/migrations/0014_views_rules.sql:34-45` |
| `refresh_effective_price` | REFRESH MATERIALIZED VIEW register.mv_effective_price (all tenants) | 4.12 s | 4.08 s | 4.29 s | 4.33 s | `db/migrations/0014_views_rules.sql:60-75` |

## Upload chunk

| Read | What it is | First run | p50 | p95 | Max | Source |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `ingest_chunk` | CSV upload: one 1,000-row chunk through jsonb_to_recordset, ON CONFLICT DO NOTHING (rolled back) | 96.2 ms | 75.0 ms | 85.0 ms | 85.3 ms | `lib/actions/register/ingest.ts:295-318` |

## Statement by statement

| Read | Statement | p50 | p95 |
| --- | --- | ---: | ---: |
| `price` | by provider | 2.59 s | 2.68 s |
| `price` | by model | 2.62 s | 2.70 s |
| `price` | by team | 2.61 s | 2.71 s |
| `price` | blended | 2.49 s | 2.59 s |
| `spend` | by team | 2.63 s | 2.71 s |
| `spend` | attribution rows | 3.53 s | 3.61 s |
| `spend_group` | self | 2.10 s | 2.18 s |
| `spend_group` | all | 2.49 s | 2.57 s |
| `spend_group` | split by model | 2.13 s | 2.19 s |
| `report` | coverage window | 3.44 s | 3.52 s |
| `report` | missing days | 7.50 s | 7.64 s |
| `report` | committed share | 2.75 s | 2.81 s |
| `alerts_share` | per account | 2.26 s | 2.33 s |
| `alerts_share` | per model | 2.28 s | 2.35 s |
| `digest` | two weeks | 1.95 s | 2.06 s |
| `digest` | movers | 2.07 s | 2.15 s |

## Plan of the slowest statement (`sources`, accounts)

```
Sort (actual rows=6 loops=1)
  Sort Key: pa.revoked_at NULLS FIRST, pa.provider, pa.display_name
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1533159 read=1783403 written=6190, temp read=5802 written=5814
  ->  Nested Loop Left Join (actual rows=6 loops=1)
        Buffers: shared hit=1533159 read=1783403 written=6190, temp read=5802 written=5814
        ->  Nested Loop Left Join (actual rows=6 loops=1)
              Buffers: shared hit=564234 read=696836 written=6005
              ->  Index Scan using provider_account_tenant_idx on provider_account pa (actual rows=6 loops=1)
                    Index Cond: (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)
                    Buffers: shared hit=1 read=1
              ->  Aggregate (actual rows=1 loops=6)
                    Buffers: shared hit=564233 read=696835 written=6005
                    ->  Merge Join (actual rows=13680 loops=6)
                          Merge Cond: ((usage_line.source_id = u.source_id) AND (usage_line.source_line_id = u.source_line_id) AND ((COALESCE((usage_line.class)::text, ''::text)) = (COALESCE((u.class)::text, ''::text))))
                          Join Filter: (u.statement_version = (max(usage_line.statement_version)))
                          Rows Removed by Join Filter: 402
                          Buffers: shared hit=564233 read=696835 written=6005
                          ->  GroupAggregate (actual rows=566287 loops=6)
                                Group Key: usage_line.source_id, usage_line.source_line_id, (COALESCE((usage_line.class)::text, ''::text))
                                Buffers: shared hit=546873 read=561585 written=5395
                                ->  Incremental Sort (actual rows=583476 loops=6)
                                      Sort Key: usage_line.source_id, usage_line.source_line_id, (COALESCE((usage_line.class)::text, ''::text))
                                      Presorted Key: usage_line.source_id, usage_line.source_line_id
                                      Full-sort Groups: 109305  Sort Method: quicksort  Average Memory: 27kB  Peak Memory: 27kB
                                      Buffers: shared hit=546873 read=561585 written=5395
                                      ->  Index Scan using usage_line_idem on usage_line (actual rows=583488 loops=6)
                                            Index Cond: (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)
                                            Buffers: shared hit=546873 read=561585 written=5395
                          ->  Sort (actual rows=14082 loops=6)
                                Sort Key: u.source_id, u.source_line_id, (COALESCE((u.class)::text, ''::text))
                                Sort Method: quicksort  Memory: 1490kB
                                Buffers: shared hit=17360 read=135250 written=610
                                ->  Bitmap Heap Scan on usage_line u (actual rows=14082 loops=6)
                                      Recheck Cond: ((tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid) AND (occurred_on >= '2026-09-12'::date))
                                      Filter: (provider_account_id = pa.id)
                                      Rows Removed by Filter: 70411
                                      Heap Blocks: exact=151944
                                      Buffers: shared hit=17360 read=135250 written=610
                                      ->  Bitmap Index Scan on usage_line_tenant_day (actual rows=105493 loops=6)
                                            Index Cond: ((tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid) AND (occurred_on >= '2026-09-12'::date))
                                            Buffers: shared hit=21 read=645
        ->  Aggregate (actual rows=1 loops=6)
              Buffers: shared hit=968925 read=1086567 written=185, temp read=5802 written=5814
              ->  Merge Join (actual rows=82080 loops=6)
                    Merge Cond: ((usage_line_1.source_id = u_1.source_id) AND (usage_line_1.source_line_id = u_1.source_line_id) AND ((COALESCE((usage_line_1.class)::text, ''::text)) = (COALESCE((u_1.class)::text, ''::text))))
                    Join Filter: (u_1.statement_version = (max(usage_line_1.statement_version)))
                    Rows Removed by Join Filter: 2413
                    Buffers: shared hit=968925 read=1086567 written=185, temp read=5802 written=5814
                    ->  GroupAggregate (actual rows=970561 loops=6)
                          Group Key: usage_line_1.source_id, usage_line_1.source_line_id, (COALESCE((usage_line_1.class)::text, ''::text))
                          Buffers: shared hit=950557 read=952325 written=184
                          ->  Incremental Sort (actual rows=999973 loops=6)
                                Sort Key: usage_line_1.source_id, usage_line_1.source_line_id, (COALESCE((usage_line_1.class)::text, ''::text))
                                Presorted Key: usage_line_1.source_id, usage_line_1.source_line_id
                                Full-sort Groups: 187326  Sort Method: quicksort  Average Memory: 27kB  Peak Memory: 27kB
                                Buffers: shared hit=950557 read=952325 written=184
                                ->  Index Scan using usage_line_idem on usage_line usage_line_1 (actual rows=999975 loops=6)
                                      Index Cond: (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)
                                      Buffers: shared hit=950557 read=952325 written=184
                    ->  Materialize (actual rows=84493 loops=6)
                          Buffers: shared hit=18368 read=134242 written=1, temp read=5802 written=5814
                          ->  Sort (actual rows=84493 loops=6)
                                Sort Key: u_1.source_id, u_1.source_line_id, (COALESCE((u_1.class)::text, ''::text))
                                Sort Method: external merge  Disk: 7736kB
                                Buffers: shared hit=18368 read=134242 written=1, temp read=5802 written=5814
                                ->  Bitmap Heap Scan on usage_line u_1 (actual rows=84493 loops=6)
                                      Recheck Cond: ((tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid) AND (occurred_on >= '2026-09-12'::date))
                                      Heap Blocks: exact=151944
                                      Buffers: shared hit=18368 read=134242 written=1
                                      ->  Bitmap Index Scan on usage_line_tenant_day (actual rows=105493 loops=6)
                                            Index Cond: ((tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid) AND (occurred_on >= '2026-09-12'::date))
                                            Buffers: shared read=666
Planning:
  Buffers: shared hit=8
Planning Time: 0.578 ms
Execution Time: 21205.391 ms
```

## What this does not show

- Warm cache. The data fits in the operating system's page cache on this machine, so these are CPU-bound numbers. Fifty million rows will not fit; the 50M run on a Neon branch (CONNECT LIST) is where reads from disk start to count.
- One busy tenant, even dates, no growth trend. Real usage is lumpier; the shape of the plan does not change with it.
- The blast-radius read (views.ts:123) is left out: it needs commitments and a price move, and the bench database has neither.

<!-- notes below are hand-written; bench-usage.ts keeps them when it rewrites this file -->

## Reading the numbers (12 Oct 2026, written by hand after the run)

**The rule says partition. The measurements say partitioning alone does not get a page under 1.5 s; the way `register.usage_line_current` removes old restatements does.** Both are stated here so the founder's line can take the second into account. This lane did not write a migration.

What the plan shows. Every read of `usage_line_current` first runs the view's inner `GROUP BY tenant_id, source_id, source_line_id, class_key` over the tenant's WHOLE history (here 1,000,000 index entries, then a merge join back to the rows). `occurred_on` is not in that grouping key, so the page's 90-day (or 30-day, or 7-day) window cannot shrink it: a Prices statement costs 2.6 s for 90 days, and the alerts job's seven-day run rate still costs 1.9 s. Four statements make the page 10 s; the Sources page runs the same dedupe twice per account and six accounts make 21 s. A monthly partition on `occurred_on` prunes the outer filter only, and the outer filter was never the expensive part.

Follow-up measurements, one session by hand on the same million rows (superuser, explicit `tenant_id` filter, warm; not part of the script, so compare the rows below with each other, not with the tables above, where the same baseline statement took 2.6 s as `app_tenant` through the policy). Statement: provider-level cost and dTok over the last 90 days, one tenant.

| Variant | Time (two runs) |
| --- | ---: |
| The view as it is, table as it is | 1.77 s, 1.69 s |
| The view as it is, table partitioned monthly on `occurred_on` | 1.93 s, 1.63 s |
| Dedupe written as "no newer version exists" (anti-join on `usage_line_idem`), table as it is | 2.65 s, 2.65 s |
| The same anti-join, table partitioned monthly | 2.70 s, 2.69 s |
| No dedupe at all (a floor, wrong answer), table as it is | 0.092 s, 0.090 s |
| No dedupe at all, table partitioned monthly | 0.059 s, 0.045 s |
| Dedupe through a small table of superseded keys, table as it is | 0.549 s, 0.553 s |
| The same, table partitioned monthly | 0.479 s, 0.453 s |

The last pair returns the same 90-day total as the view (103,233.587440 in every formulation that was checked). The "small table" is one row per superseded `(tenant, source_id, source_line_id, class_key, statement_version)`, 29,999 rows here, one for every row a restatement replaced. The ingest would write it in the same statement as the restating row, because `usage_line` is append-only by grant (Invariant 15) and no flag on the row can be updated. I built it with one `CREATE TABLE AS` for this test; I did not measure the cost of keeping it. The view over it reads only the window's rows and probes the 30,000-row set. Partitioning on top of that is a small gain (0.55 s to 0.46 s), which is the whole reason the partitioning rule exists and is not why the pages are slow.

Two further facts the decision needs.

- A partitioned `usage_line` cannot keep `usage_line_idem` as it is: a unique index on a partitioned table must contain the partition key, so `occurred_on` would join `(tenant_id, source_id, source_line_id, statement_version, class_key)`. A replay whose `occurred_on` differs from the stored row would then insert a second row instead of conflicting. Invariant 22 (a replayed statement moves no cost) holds only while a source never moves a line to another day; the CSV adapters and the connectors would need to be checked for that before the key changes.
- The anti-join wording is not a drop-in: on a whole-history sum it took 5.6 s against 2.4 s for the view as it is. The superseded-keys wording was not measured on whole-history reads. Report generation is the one page that reads all history (13.9 s at p95); the nightly job and the two view refreshes are jobs and are not page-bound.

What is fine. The upload path is not the problem: a 1,000-row chunk through `jsonb_to_recordset ... ON CONFLICT DO NOTHING` takes 75 ms (p95 85 ms) with a million rows already in the table. The load itself ran at about 22,000 rows/s.

Machine. Node process peak resident 707 MiB; the database container read 374-384 MiB at two samples during the run; table and indexes 387 MiB together. Well under the 2 GB limit. The scratch database `exchangeof_ai_bench` was dropped at the end of the run and again after the follow-up session; `\l` lists only `exchangeof_ai`, `_demo`, `_e2e` and `_tpl`.

### CONNECT LIST row (50M)

Run the same script against a Neon branch of a migrated database, with the branch's own doors:

```
BENCH_DATABASE_MIGRATOR_URL=<branch migrator url> BENCH_DATABASE_URL=<branch app_login url> \
  pnpm tsx scripts/bench-usage.ts --rows 50000000 --runs 8 --i-know-this-is-a-scratch-branch \
  --report docs/build/reports/r4-usage-bench-50m.md
```

Budget: the load is 200 server-side statements of 250,000 rows; at this machine's rate that is about 40 minutes, more once the indexes are large. The 20-run read at 1M took about 35 minutes in all, and the same reads at 50M may take an order of magnitude longer each, which is why the command above asks for 8 runs (p95 is then the slowest). Run it where it can be left alone, and delete the branch afterwards (in external mode the script leaves its `bench-*` tenants in place). The verdict line is the same rule. At 50M the data will not sit in cache, so expect the plan to show reads from disk. Decide partitioning, or the superseded-keys view, from that run together with this one.
