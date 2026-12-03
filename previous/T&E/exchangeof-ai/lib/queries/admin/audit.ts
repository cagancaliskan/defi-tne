/* /admin/audit — the global chain viewer, per-tenant verify, barrier-crossing attempts,
   the impersonation log (P5I brief build item 1; ADR-05).

   NOTHING HERE REHASHES A CHAIN UNLESS SOMEONE ASKED FOR THAT ONE CHAIN (SECURITY-R1 SEC-016).
   The page used to run `verifyOneChain` for EVERY chain on every render — full scans and a
   TypeScript rehash of the whole venue, opened by any session that reached the page before its
   gate refused it. The verdict a reader sees is now the nightly `audit_verify` job's, stored with
   that run (`lastAuditVerdicts`); `verifyRequestedChain` rehashes the ONE chain a reader names,
   and nothing else. Every chain filter is `tenant_id = $1` or `tenant_id is null`, which the
   `(tenant_id, id)` index answers, never `coalesce(tenant_id::text, …) = $1`, which it cannot.

   THE INDEX ADMINISTRATOR'S CHAINS ARE NOT HERE (0052, debt #46; SEC-018). Every read below runs as
   the acting staff seat, and 0052's restrictive `staff_no_index_chain` takes those chains out of
   that role's rows and heads: the list, the barrier attempts, the impersonation log and a requested
   verify all answer as if they did not exist. The chain helpers that take a transaction read
   whatever their caller's role may — the nightly jobs read the index chains as app_index. */
import { verifyChain, type AnchoredHead, type AuditRow, type ChainBreakReason } from '@/domain/audit'
import type { AppObservation } from '@/lib/fmt/figure'
import type { AppSession } from '@/lib/auth/session'
import { requireRead } from '@/lib/queries/read-refused'
import { needOf } from '@/lib/queries/staff-reads'
import { countObs, raw, readAsAdmin, rows, toIso, type Tx } from './sql'

/* THE READER IS CHECKED HERE TOO (SECURITY-R1 SEC-016; ADR-0012 the query belt, 25 Sep 2026).
   The audit page once called these before its frame's gate, so any session that reached the
   route ran a venue-wide chain listing as `app_staff`. The page gate is the first layer; this is
   the second: every read below runs through `readAsAdmin` with its row in
   lib/queries/staff-reads.ts (`admin.audit.read`), and `requireRead` THROWS `ReadRefused` before
   any transaction for a seat without the verb — held, impersonated, misfit or simply another
   role. It used to answer empty ("no chains, nothing verified"), and an empty chain list reads
   as a venue with nothing recorded: throw, don't answer a false zero. The chain helpers that
   take a transaction (`readAuditChain`, `readChainHead`, …) run inside a caller's transaction —
   the nightly job's, or one of these — and carry no belt of their own. */

/* ── one read of a chain, for every verifier (24 Sep 2026, Wave 0 T3) ─────────────────────

   `/admin/audit` said 0 of 30 chains intact, and the nightly `audit_verify` job would have
   paged a Sev-1 for every one of them. Nothing was tampered with: the three reads of the
   chain — this page's verifier, the job's verifier and the job's hourly ship — each
   re-assembled the row differently from the bytes `writeAudit` hashed
   (lib/queries/auth/audit.ts), in three ways:

     at     the writer hashes `clock().iso()` — `2026-09-14T09:00:00.000Z`. The readers took
            `at::text`, which is `2026-09-14 09:00:00+00`: a different string, so row 0 of
            every chain recomputed a different hash.
     ip     the writer hashes the address as given — `127.0.0.1`. `ip::text` on an `inet` is
            `127.0.0.1/32`. `host(ip)` is the address alone.
     order  `select id::text … order by id` sorts by the OUTPUT column, which is the text:
            '101' < '15' < '198' < '61'. The chain was walked out of order, so even with the
            first two fixed a chain broke at the first place its ids changed digit count. It
            also made the ship's high-water mark the lexicographically last id, not the
            highest one.

   The register's own verifier (`lib/queries/register/governance.ts` `verifyTenantChain`)
   already read it the right way; these three now read it through the one query and the one
   mapper below, so there is exactly one place where "the row as it was hashed" is defined. */

/** An `ops.audit_event` row as the driver returns it through `AUDIT_EVENT_COLUMNS`. */
export type AuditEventDbRow = {
  id: string
  tenant_id: string | null
  action: string
  resource_type: string | null
  resource_id: string | null
  actor_user_id: string | null
  actor_role: string | null
  ip: string | null
  at: Date | string
  detail: unknown
  prev_hash: string
  hash: string
}

/** The row as `writeAudit` hashed it: `ip` is `host(ip)`, `at` is the raw timestamptz (the
 *  mapper renders it to the writer's ISO-Z-millisecond form). Qualified by the `e` alias, so
 *  an `order by e.id` in the same query sorts by the bigint column and never by the text. */
export const AUDIT_EVENT_COLUMNS = raw`e.id::text as id, e.tenant_id::text as tenant_id, e.action, e.resource_type, e.resource_id,
       e.actor_user_id::text as actor_user_id, e.actor_role, host(e.ip) as ip, e.at, e.detail, e.prev_hash, e.hash`

/** One stored row → the exact object `verifyChain` recomputes the hash from (plus its `id`,
 *  which `verifyChain` strips before hashing and callers use for position and high-water). */
export function toAuditChainRow(r: AuditEventDbRow): AuditRow & { id: string } {
  const at = toIso(r.at)
  if (at === null) throw new TypeError(`lib/queries/admin/audit: audit_event ${r.id} has no \`at\``)
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    action: r.action,
    resource_type: r.resource_type,
    resource_id: r.resource_id,
    actor_user_id: r.actor_user_id,
    actor_role: r.actor_role,
    ip: r.ip,
    at,
    detail: (r.detail ?? {}) as AuditRow['detail'],
    prev_hash: r.prev_hash,
    hash: r.hash,
  }
}

/** The platform chain's key (`core.zero_uuid()`). */
export const PLATFORM_CHAIN_KEY = '00000000-0000-0000-0000-000000000000'

const CHAIN_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a string shaped like a chain key (any uuid Postgres accepts, the zero uuid too). */
export function isChainKey(v: unknown): v is string {
  return typeof v === 'string' && CHAIN_KEY.test(v)
}

/** The `where` of one chain, in the form the `(tenant_id, id)` index answers. */
function chainFilter(chainKey: string) {
  if (!isChainKey(chainKey)) throw new TypeError(`lib/queries/admin/audit: not a chain key: ${JSON.stringify(chainKey)}`)
  return chainKey.toLowerCase() === PLATFORM_CHAIN_KEY ? raw`e.tenant_id is null` : raw`e.tenant_id = ${chainKey}::uuid`
}

/** Every row of one chain (a tenant's uuid, or the zero uuid for the platform chain), in
 *  write order — up to and including `upToId` when one is given. The caller picks the role: the
 *  admin page reads as the acting session, the jobs as the system.
 *
 *  THE HEAD FIRST, THEN THE ROWS UP TO IT (fix round, verifier 3 #2). The verifiers used to read
 *  the heads and the rows in separate statements, so a write landing between the two — the
 *  platform chain takes one per sign-in and per request error — was read as a `head` break and
 *  paged a false Sev-1. A chain's ids are handed out and committed in chain order (`writeAudit`
 *  locks the head before its INSERT draws the id), so reading the head and then the rows with
 *  `id <= head.last_id` is one consistent cut; a tail that was really cut still fails the head. */
export async function readAuditChain(tx: Tx, chainKey: string, upToId?: string | null): Promise<(AuditRow & { id: string })[]> {
  const upTo = upToId ? raw`and e.id <= ${upToId}::bigint` : raw``
  const found = await rows<AuditEventDbRow>(
    tx,
    raw`select ${AUDIT_EVENT_COLUMNS}
          from ops.audit_event e
         where ${chainFilter(chainKey)} ${upTo}
         order by e.id`,
  )
  return found.map(toAuditChainRow)
}

/** One chain's `ops.audit_chain_head`, or null when the database holds none. */
export type ChainHead = { chainKey: string; lastHash: string; lastId: string | null }

export async function readChainHeads(tx: Tx): Promise<ChainHead[]> {
  const found = await rows<{ chain_key: string; last_hash: string; last_id: string | null }>(
    tx,
    raw`select chain_key::text, last_hash, last_id::text from ops.audit_chain_head order by chain_key`,
  )
  return found.map((r) => ({ chainKey: r.chain_key, lastHash: r.last_hash, lastId: r.last_id }))
}

export async function readChainHead(tx: Tx, chainKey: string): Promise<ChainHead | null> {
  if (!isChainKey(chainKey)) return null
  const found = await rows<{ chain_key: string; last_hash: string; last_id: string | null }>(
    tx,
    raw`select chain_key::text, last_hash, last_id::text from ops.audit_chain_head where chain_key = ${chainKey}::uuid`,
  )
  const r = found[0]
  return r ? { chainKey: r.chain_key, lastHash: r.last_hash, lastId: r.last_id } : null
}

/* A JOB'S OWN DETAIL IS ONE LEVEL DOWN. `runKind` (lib/jobs/runner.ts) stores a job's whole
   return value as `ops.job_run.detail`, and the audit jobs return `{ kind, at, examined, changed,
   detail }` — so what they keep is at `detail->'detail'`. Every read below takes that first and
   the flat shape second (a run recorded by hand, or by an older runner). */
const RUN_DETAIL = (key: 'anchor' | 'verdicts') => raw`coalesce(detail->'detail'->${key}::text, detail->${key}::text)`

/** The last anchor the hourly `audit_ship` sent outside the database (SEC-032): the heads it
 *  mailed the digest of, kept on that run's detail as `anchor`. Null before the first. */
export type StoredAnchor = { at: string; digest: string; heads: AnchoredHead[] }

export async function readLatestAnchor(tx: Tx): Promise<StoredAnchor | null> {
  const found = await rows<{ anchor: { at?: unknown; digest?: unknown; heads?: unknown } | null }>(
    tx,
    raw`select ${RUN_DETAIL('anchor')} as anchor
          from ops.job_run
         where kind = 'audit_ship' and status = 'done' and ${RUN_DETAIL('anchor')}->>'digest' is not null
         order by started_at desc, finished_at desc
         limit 1`,
  )
  const a = found[0]?.anchor
  if (!a || typeof a.digest !== 'string' || !Array.isArray(a.heads)) return null
  const heads = (a.heads as unknown[]).flatMap((h): AnchoredHead[] => {
    const x = h as Partial<AnchoredHead> | null
    return x && typeof x.chain_key === 'string' && typeof x.last_hash === 'string' ? [{ chain_key: x.chain_key, last_id: typeof x.last_id === 'string' ? x.last_id : null, last_hash: x.last_hash }] : []
  })
  return { at: typeof a.at === 'string' ? a.at : '', digest: a.digest, heads }
}

/** This chain's entry in an anchor, in the shape `verifyChain` takes. */
export function anchorFor(anchor: StoredAnchor | null, chainKey: string): { lastId: string; lastHash: string } | null {
  const h = anchor?.heads.find((x) => x.chain_key === chainKey.toLowerCase())
  return h && h.last_id ? { lastId: h.last_id, lastHash: h.last_hash } : null
}

/** One chain's rows above `afterId` (every row when it is null), in write order — the hourly
 *  ship's read. Each line it ships is the hashed row itself, so a copy outside the database can
 *  be re-verified with `verifyChain` alone.

    ONE MARK PER CHAIN (SEC-032). An identity id is drawn at INSERT and becomes visible at COMMIT,
    so reading the whole table by `id > lastId` skipped for ever a row whose writer committed
    after a higher id — on another chain — had already shipped. Within ONE chain that cannot
    happen: `writeAudit`, the only writer, locks the chain head before its INSERT draws the id, so
    a chain's ids are handed out, and committed, in chain order. Above a chain's own mark nothing
    of that chain is still in flight. */
export async function readChainSince(tx: Tx, chainKey: string, afterId: string | null): Promise<(AuditRow & { id: string })[]> {
  const after = afterId === null ? raw`true` : raw`e.id > ${afterId}::bigint`
  const found = await rows<AuditEventDbRow>(
    tx,
    raw`select ${AUDIT_EVENT_COLUMNS}
          from ops.audit_event e
         where ${chainFilter(chainKey)} and ${after}
         order by e.id`,
  )
  return found.map(toAuditChainRow)
}

/** `events` is an `AppObservation`, not a bare number (wave-2 review P5-I#1) — its
 *  `observedAt` is the chain's own last event time, so the count reads as "as of when we
 *  last saw this chain move", not "as of now". */
export type ChainSummaryRow = { chainKey: string; tenantName: string | null; events: AppObservation; lastAt: string | null; lastHash: string }

/** Every chain the operating side keeps — never an index administrator's (0052, debt #46): 0052's
 *  `staff_no_index_chain` already hides those heads and rows from this role, and the list says so
 *  itself, so a policy loosened later cannot put one back on the page. The regulator reads them. */
export async function listChains(session: AppSession): Promise<ChainSummaryRow[]> {
  const found = await readAsAdmin(session, needOf('admin/audit.listChains'), (tx) =>
    rows<{ chain_key: string; tenant_name: string | null; events: string; last_at: string | null; last_hash: string }>(
      tx,
      // Each count is an index range on (tenant_id, id); the last event is the head's own row.
      raw`select h.chain_key::text, t.display_name as tenant_name,
                 (case when h.chain_key = core.zero_uuid()
                       then (select count(*) from ops.audit_event e where e.tenant_id is null)
                       else (select count(*) from ops.audit_event e where e.tenant_id = h.chain_key) end)::text as events,
                 (select e.at from ops.audit_event e where e.id = h.last_id)::text as last_at,
                 h.last_hash
          from ops.audit_chain_head h
          left join core.tenant t on t.id = h.chain_key
          where not ops.is_index_chain(h.chain_key)
          order by t.display_name nulls first`,
    ),
  )
  return found.map((r) => {
    const lastAt = toIso(r.last_at)
    return { chainKey: r.chain_key, tenantName: r.tenant_name, events: countObs(Number(r.events), lastAt ?? undefined), lastAt, lastHash: r.last_hash } // lint-fmt-allow: integer count, not money
  })
}

/** One break as the page and the job report it: the row's position, its id, and why. */
export type VerifyBreak = { index: number; id: string | null; reason: ChainBreakReason }

export type VerifyResult = { ok: boolean; events: number; brokenAt: number | null; breaks: VerifyBreak[] }

/** Rehash ONE chain now, against its genesis, its stored head and its last anchor. */
export async function verifyOneChain(session: AppSession, chainKey: string): Promise<VerifyResult> {
  const { chainRows, head, anchor } = await readAsAdmin(session, needOf('admin/audit.verifyOneChain'), async (tx) => {
    // The head first, then the rows up to it (see `readAuditChain`).
    const head = await readChainHead(tx, chainKey)
    return { head, chainRows: await readAuditChain(tx, chainKey, head?.lastId ?? null), anchor: await readLatestAnchor(tx) }
  })
  const verdict = verifyChain(chainRows, { chainKey, head, anchor: anchorFor(anchor, chainKey) })
  return {
    ok: verdict.ok,
    events: chainRows.length,
    brokenAt: verdict.brokenAt ?? null,
    breaks: verdict.breaks.map((b) => ({ index: b.index, id: b.id ?? null, reason: b.reason })),
  }
}

/** The one chain a reader asked to check (`/admin/audit?verify=<chain key>`), or null when
 *  the value is not a chain key or names no chain on record. A malformed value is an answer,
 *  never a 500, and only the named chain is ever read. */
export async function verifyRequestedChain(session: AppSession, requested: unknown): Promise<{ chainKey: string; result: VerifyResult } | null> {
  const need = needOf('admin/audit.verifyRequestedChain')
  requireRead(session, need)
  if (!isChainKey(requested)) return null
  const chainKey = requested.toLowerCase()
  const head = await readAsAdmin(session, need, (tx) => readChainHead(tx, chainKey))
  if (!head) return null
  return { chainKey, result: await verifyOneChain(session, chainKey) }
}

/** One chain's verdict as the nightly `audit_verify` stored it (lib/jobs/audit.ts). */
export type StoredChainVerdict = { ok: boolean; events: number; breaks: number; firstBreakId: string | null }

/** The last `audit_verify` run's verdict for every chain it checked, and when it finished.
 *  `verifiedAt` is null before the first run; a chain opened since is simply absent. */
export type LastAuditVerdicts = { verifiedAt: string | null; byChain: Record<string, StoredChainVerdict> }

export async function lastAuditVerdicts(session: AppSession): Promise<LastAuditVerdicts> {
  const found = await readAsAdmin(session, needOf('admin/audit.lastAuditVerdicts'), (tx) =>
    rows<{ finished_at: string | null; verdicts: unknown }>(
      tx,
      raw`select finished_at::text, ${RUN_DETAIL('verdicts')} as verdicts
            from ops.job_run
           where kind = 'audit_verify' and status = 'done' and ${RUN_DETAIL('verdicts')} is not null
           order by started_at desc, finished_at desc
           limit 1`,
    ),
  )
  const r = found[0]
  if (!r) return { verifiedAt: null, byChain: {} }
  return { verifiedAt: toIso(r.finished_at), byChain: parseStoredVerdicts(r.verdicts) }
}

/** The stored map, re-checked field by field: a job_run row is data, not a type. */
export function parseStoredVerdicts(v: unknown): Record<string, StoredChainVerdict> {
  const out: Record<string, StoredChainVerdict> = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [key, value] of Object.entries(v as Record<string, unknown>)) {
    const x = value as Partial<StoredChainVerdict> | null
    if (!isChainKey(key) || !x || typeof x.ok !== 'boolean') continue
    out[key] = {
      ok: x.ok,
      events: typeof x.events === 'number' ? x.events : 0,
      breaks: typeof x.breaks === 'number' ? x.breaks : 0,
      firstBreakId: typeof x.firstBreakId === 'string' ? x.firstBreakId : null,
    }
  }
  return out
}

export type EventRow = { id: string; tenantName: string | null; action: string; actorUserId: string | null; resource: string | null; at: string | null }

export async function barrierCrossingAttempts(session: AppSession, limit = 100): Promise<EventRow[]> {
  return eventsByAction(session, needOf('admin/audit.barrierCrossingAttempts'), 'barrier_crossing_attempt', limit)
}

export async function impersonationLog(session: AppSession, limit = 100): Promise<EventRow[]> {
  const found = await readAsAdmin(session, needOf('admin/audit.impersonationLog'), (tx) =>
    rows<{ id: string; tenant_name: string | null; action: string; actor_user_id: string | null; resource_id: string | null; at: string }>(
      tx,
      raw`select e.id::text, t.display_name as tenant_name, e.action, e.actor_user_id::text, e.resource_id, e.at::text
          from ops.audit_event e left join core.tenant t on t.id = e.tenant_id
          where e.action in ('auth.impersonate', 'auth.impersonate.stop')
          order by e.at desc limit ${limit}`,
    ),
  )
  return found.map((r) => ({ id: r.id, tenantName: r.tenant_name, action: r.action, actorUserId: r.actor_user_id, resource: r.resource_id, at: toIso(r.at) }))
}

async function eventsByAction(session: AppSession, need: ReturnType<typeof needOf>, action: string, limit: number): Promise<EventRow[]> {
  const found = await readAsAdmin(session, need, (tx) =>
    rows<{ id: string; tenant_name: string | null; action: string; actor_user_id: string | null; resource_id: string | null; at: string }>(
      tx,
      raw`select e.id::text, t.display_name as tenant_name, e.action, e.actor_user_id::text, e.resource_id, e.at::text
          from ops.audit_event e left join core.tenant t on t.id = e.tenant_id
          where e.action = ${action}
          order by e.at desc limit ${limit}`,
    ),
  )
  return found.map((r) => ({ id: r.id, tenantName: r.tenant_name, action: r.action, actorUserId: r.actor_user_id, resource: r.resource_id, at: toIso(r.at) }))
}
