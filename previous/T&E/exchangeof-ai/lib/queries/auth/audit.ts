/* One audit row per action, hashed into the tenant's chain.

   COMMON.md §9: every Server Action writes an `audit_event`, and a refusal writes one too —
   a refusal the system cannot prove it made is a refusal that did not happen.

   ADR-05 puts the hash in TypeScript and the linkage in the database, and both halves are
   here: `chainHash(prevHash, row)` from `domain/audit` computes the bytes (RFC 8785
   canonical JSON), and P1's `ops.link_audit_event` trigger refuses the INSERT if the
   `prev_hash` we wrote is not the head it holds `FOR UPDATE`. Two writers racing therefore
   do not silently fork the chain.

   The read of the head and the insert are in ONE transaction for the same reason, and that
   transaction first takes the chain's advisory lock (SEC2-040, at `insertAudit`), so two
   writers of one chain queue rather than race — the first row of a chain included.

   Nothing sensitive goes into `detail`: `lib/log.ts`'s redaction covers the log line, not
   the database, so the caller passes identifiers and never a value. */
import { cache } from 'react'

import { chainHash, genesisHash } from '@/domain/audit'
import { coarsenIp } from '@/lib/auth/client-ip'
import { clock } from '@/lib/clock'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { asStaff, isMissingSchemaObject, isNotGranted, raw, rows, type Tx } from './sql'

export type AuditInput = {
  /** Null for platform-level events (a signup that has no organisation yet). */
  tenantId: string | null
  actorUserId: string | null
  actorRole?: string | null
  /** `auth.sign_in`, `auth.impersonate`, `barrier_crossing_attempt`, `onboarding.kyb.submit`… */
  action: string
  /** `tenant:<id>`, `waitlist_entry:<id>` — a stable reference, never a value. */
  resource?: string
  ip?: string | null
  meta?: Record<string, string | number | boolean | null>
  /** SEC-033: a privileged act that must not happen unrecorded. The row is written FIRST, and
   *  a row that cannot be written THROWS `AuditUnavailable` instead of answering null, so the
   *  caller stops before the effect (fail closed). Every other caller keeps the old contract:
   *  a lost row is logged and the action still reports its own outcome. */
  required?: boolean
  /** 0052 (debt #46): the row is the index administrator's and is written as app_index, on the
   *  chain of `tenantId` — or, with `tenantId: null`, of the administrator's own organisation. Set
   *  only by the index area: lib/actions/index/guard.ts for an index seat, and lib/jobs/index.ts. */
  chain?: 'index'
}

/** Thrown by `writeAudit({ required: true })` when the row could not be written. */
export class AuditUnavailable extends Error {
  readonly code = 'audit_unavailable'
  constructor(readonly action: string) {
    super(`audit_unavailable: ${action}`)
    this.name = 'AuditUnavailable'
  }
}

/* THE ADDRESS ON A ROW (SECURITY-R1 SEC-013, SEC-037).

   · CANONICAL. The row is hashed with the address as written here and read back by the
     verifier as `host(ip)`; `2001:DB8:0:0::1` hashed as received broke verification at that
     row for ever. `coarsenIp` canonicalises (lib/auth/client-ip.ts `canonicalIp`, the exact
     string Postgres prints) before anything else.
   · COARSE. The chain is append-only and kept for ever, so it keeps the network, not the
     machine: IPv4 /24, IPv6 /48 (founder question 12, built as its default; FOUNDER INPUT). The
     exact address lives only in `auth.session`, for the session's life.
   · NEVER A LOST ROW. A value that is not an address becomes null; and if the cast still
     fails (22P02), the row is written again with no address rather than dropped — an action
     with no audit row was the defect. */
function rowIp(ip: string | null | undefined): string | null {
  return coarsenIp(ip ?? null)
}

function isBadAddress(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === '22P02'
}

function splitResource(resource: string | undefined): { type: string | null; id: string | null } {
  if (!resource) return { type: null, id: null }
  const i = resource.indexOf(':')
  return i === -1 ? { type: resource, id: null } : { type: resource.slice(0, i), id: resource.slice(i + 1) }
}

/** Writes the row and returns its id, or null when the chain cannot be written. An audit
 *  row that cannot be written is logged loudly and the action still reports its own
 *  outcome: refusing to tell a person what happened because the log failed would trade one
 *  missing record for two. */
export async function writeAudit(input: AuditInput): Promise<string | null> {
  return input.chain === 'index' ? writeIndexAudit(input) : writeOn(input, 'auto')
}

/* THE INDEX ADMINISTRATOR'S CHAIN IS WRITTEN AS app_index (debt #46; 0052; SEC-018, LP-6b).

   0052 takes every index administrator's chain (a `benchmark_admin` tenant's) out of the operating
   side's policies: a te_staff seat neither reads nor writes a row of it, nor moves its head. Its
   rows are therefore written in an index transaction (`withIndex`), where 0052's `index_r` /
   `index_i` / `index_chain` policies are the window.

     · `writeAudit({ …, chain: 'index' })` → `writeIndexAudit` — the index area's writes
       (lib/actions/index/guard.ts for an index seat, lib/jobs/index.ts). One entry point, so every
       test that stands in for `writeAudit` stands in for this too. A null `tenantId` means "the
       index administrator's own chain": the benchmark_admin organisation, read as app_index. With
       no such organisation (a bare test database) there is nothing to keep apart, and the row goes
       to the platform chain as before.
     · `writeAudit` without it — every other caller. A row for a tenant chain asks
       `ops.is_index_chain` first, under the chain's lock, and an index chain's row is written by the
       index transaction instead, so a shared guard (settings, two-step, a refusal on an area gate)
       that writes on behalf of an index seat cannot forget the barrier. A platform row (no tenant)
       never asks.

   tests/perimeter/index-audit-writes.test.ts holds the index area to `chain: 'index'`. */
async function writeIndexAudit(input: AuditInput): Promise<string | null> {
  let tenantId = input.tenantId
  if (tenantId === null) {
    try {
      tenantId = await indexAdministratorChain()
    } catch (e) {
      return auditFailed(input, e)
    }
    if (tenantId === null) {
      log.warn('auth.audit.no_index_chain', { action: input.action })
      return writeOn(input, 'auto')
    }
  }
  return writeOn({ ...input, tenantId }, 'index')
}

/** The index administrator's organisation (the single `benchmark_admin` tenant, GOV3), read as
 *  app_index — the chain an index job's rows belong to. Null when there is none. */
async function indexAdministratorChain(): Promise<string | null> {
  const found = await asIndexWriter({ userId: null, role: null, tenantId: null }, (tx) =>
    rows<{ id: string }>(tx, raw`select id::text from core.tenant where org_type = 'benchmark_admin' order by id limit 1`),
  )
  return found[0]?.id ?? null
}

type Writer = 'auto' | 'index'

async function writeOn(input: AuditInput, writer: Writer): Promise<string | null> {
  try {
    return await insertAudit(input, rowIp(input.ip), writer)
  } catch (e) {
    if (isBadAddress(e)) {
      log.warn('auth.audit.ip_refused', { action: input.action })
      try {
        return await insertAudit(input, null, writer)
      } catch (again) {
        return auditFailed(input, again)
      }
    }
    return auditFailed(input, e)
  }
}

function auditFailed(input: AuditInput, e: unknown): null {
  if (isMissingSchemaObject(e) || isNotGranted(e)) {
    log.warn('auth.audit.unavailable', { action: input.action, resource: input.resource, code: (e as { code?: string }).code })
  } else {
    log.error('auth.audit.failed', { action: input.action, error: e })
  }
  if (input.required) throw new AuditUnavailable(input.action)
  return null
}

/* THE FIRST ROW OF A CHAIN (SECURITY-R2 SEC2-040). `FOR UPDATE` locks the chain's head row —
   and a chain with no row yet has nothing to lock, so two first events both read "no head",
   both hash from the genesis, and the second insert of `ops.audit_chain_head` fails 23505: its
   row was logged and dropped. A transaction-scoped advisory lock on the chain key, taken as the
   transaction's first statement, puts every writer of one chain in line whether the head exists
   or not; the loser then reads the winner's head. One key per chain, so chains never wait on
   each other. */
async function insertAudit(input: AuditInput, ip: string | null, writer: Writer): Promise<string | null> {
  // An index administrator's chain, met by a shared writer: the staff transaction wrote nothing.
  const first = writer === 'index' ? INDEX_CHAIN : await insertOn(input, ip, 'staff')
  if (first !== INDEX_CHAIN) return first
  const written = await insertOn(input, ip, 'index')
  return written === INDEX_CHAIN ? null : written
}

/** What the staff transaction answers when the row belongs to an index chain (0052). */
const INDEX_CHAIN = Symbol('index_chain')

function inChain<T>(input: AuditInput, side: 'staff' | 'index', fn: (tx: Tx) => Promise<T>): Promise<T> {
  return side === 'index' ? asIndexWriter({ userId: input.actorUserId, role: input.actorRole ?? null, tenantId: input.tenantId }, fn) : asStaff(input.actorUserId, fn)
}

/** `withIndex` (lib/db/withSession.ts), spelt through `withSession` so a test that stands in for
 *  the one transaction opener stands in for this one too. */
function asIndexWriter<T>(ctx: { userId: string | null; role: string | null; tenantId: string | null }, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ ...ctx, orgType: 'benchmark_admin' }, fn)
}

async function insertOn(input: AuditInput, ip: string | null, side: 'staff' | 'index'): Promise<string | null | typeof INDEX_CHAIN> {
  const { type, id } = splitResource(input.resource)
  const at = clock().iso()
  const inserted = await inChain(input, side, async (tx) => {
    await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('audit_chain:' || coalesce(${input.tenantId}::uuid, core.zero_uuid())::text, 0))`)
    if (side === 'staff' && input.tenantId !== null) {
      const chain = await rows<{ index_chain: boolean }>(tx, raw`select ops.is_index_chain(${input.tenantId}::uuid) as index_chain`)
      if (chain?.[0]?.index_chain === true) return INDEX_CHAIN
    }
    const head = (await rows<{ last_hash: string }>(
      tx,
      raw`select last_hash from ops.audit_chain_head
           where chain_key = coalesce(${input.tenantId}::uuid, core.zero_uuid())
           for update`,
    ))[0]

    const prevHash = head?.last_hash ?? genesisHash(input.tenantId)
    const row = {
      tenant_id: input.tenantId,
      actor_user_id: input.actorUserId,
      actor_role: input.actorRole ?? null,
      action: input.action,
      resource_type: type,
      resource_id: id,
      ip,
      at,
      detail: (input.meta ?? {}) as Record<string, string | number | boolean | null>,
      prev_hash: prevHash,
    }
    const hash = chainHash(prevHash, row)

    return rows<{ id: string }>(
      tx,
      raw`insert into ops.audit_event
            (tenant_id, actor_user_id, actor_role, action, resource_type, resource_id, ip, at, detail, prev_hash, hash)
          values (${input.tenantId}::uuid, ${input.actorUserId}::uuid, ${input.actorRole ?? null},
                  ${input.action}, ${type}, ${id}, ${ip}::inet, ${at}::timestamptz,
                  ${JSON.stringify(row.detail)}::jsonb, ${prevHash}, ${hash})
          returning id::text`,
    )
  })
  if (inserted === INDEX_CHAIN) return INDEX_CHAIN
  const rowId = inserted[0]?.id ?? null
  if (rowId === null && input.required) throw new AuditUnavailable(input.action)
  return rowId
}

/** SEC-034: true when this person signed in from this device (lib/auth/device.ts `deviceKey`)
 *  within the last `days` days of business time — read off their own sign-in rows on the
 *  platform chain. A read that fails answers false, which sends the notice: a spurious "new
 *  sign-in" mail costs a glance, a missing one costs the warning. */
export async function seenDeviceRecently(userId: string, device: string, days = 30): Promise<boolean> {
  const since = clock().iso()
  try {
    const found = await asStaff(null, (tx) =>
      rows<{ hit: boolean }>(
        tx,
        raw`select exists (
              select 1 from ops.audit_event
               where tenant_id is null and actor_user_id = ${userId}::uuid and action = 'auth.sign_in'
                 and detail->>'outcome' = 'ok' and detail->>'device' = ${device}
                 and at >= ${since}::timestamptz - make_interval(days => ${days})
            ) as hit`,
      ),
    )
    return found[0]?.hit === true
  } catch (e) {
    log.warn('auth.audit.device_read_failed', { error: e })
    return false
  }
}

/* ── once per request ──────────────────────────────────────────────────────────────────

   A refusal can be reached twice in one render: the (index) route group's layout and the
   page's own frame both answer a staff seat at /index/*, and Next renders a layout and its
   page side by side (the page runs whether or not the layout renders `children`). Two
   rows for one attempt would make the register over-count what happened, so the area gate
   writes through this: the first caller in a request writes the row, every later caller
   with the same key gets the same id back. `cache` is React's per-request memo on the
   server; outside a request (a unit test) it is a pass-through and every call writes. */
const requestSlot = cache((key: string): { id?: Promise<string | null> } => {
  void key
  return {}
})

/** `writeAudit`, at most once per request for `key` (session id · action · resource). */
export function writeAuditOnce(key: string, input: AuditInput): Promise<string | null> {
  const slot = requestSlot(key)
  slot.id ??= writeAudit(input)
  return slot.id
}
