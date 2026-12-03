/* The platform-wide audit jobs (ADR-05, ADR-17; 16 §10; P5I-admin-dashboards.md build
   item 1's `audit_verify`/`audit_ship`).

     audit_verify   nightly, over EVERY chain (`ops.audit_chain_head`, every tenant, the
                    platform chain and the benchmark_admin chains alike) — not only the
                    index administrator's own, which is what `lib/jobs/index.ts`'s (P5-F)
                    same-named job checks (see this package's report: the two should be
                    reconciled, since `domain.enums.JOB_KIND` has one 'audit_verify' slot
                    and this runner registers this package's version as the canonical one,
                    a strict superset of P5-F's). A break in any chain pages a Sev-1
                    `ops.internal_alert` naming the chain and EVERY broken row, and
                    proposes a halt — the halt itself stays an officer's four-eyes act
                    (08 §11), never something a job writes on its own authority. The verdict
                    of every chain is kept on the run (`detail.verdicts`), which is what
                    /admin/audit shows (SEC-016) instead of rehashing the venue per request.

     audit_ship     hourly. First it ANCHORS: the head of every chain, and the sha256 of all of
                    them, mailed to compliance and the auditor (SEC-032 — below). Then it
                    exports every `ops.audit_event` row written since the last successful ship
                    to `${AUDIT_SHIP_DIR}` as one JSONL file plus a manifest naming its sha256
                    (docs/debt-register.md #5: "local AUDIT_SHIP_DIR until [the first external
                    auditor], then Object Lock") — chain by chain, from each chain's own
                    high-water mark, and only to a directory that outlives the process. The marks
                    are the last successful runs' own `detail.marks`, read back rather than
                    stored twice.

   WHAT SEC-032 CHANGED, AND WHY. The hash is unkeyed and the trigger checks linkage only, so
   the chain is tamper-evident against people who could not write the table anyway. The one
   actor who can (the migrator, a restore, a database operator) could delete a sanctions or
   impersonation row, relink the rest and move the head, and every verifier said intact:
     · the verifier trusted row 0's `prev_hash` and never looked at the head — it now checks
       the genesis, the stored head, and the last anchor (`verifyChain`'s expectations);
     · nothing outside the database held a reference value — the hourly anchor mail does now,
       until a KMS-signed head in object-locked storage replaces it (founder question 13);
     · the ship wrote to `.data/audit-ship`, which a Vercel function never keeps — it now
       refuses a directory that does not persist, and pages instead;
     · the ship read `id > lastId` over the whole table, which skips a row that commits after
       a higher id on ANOTHER chain shipped — it now keeps one mark per chain. Within a chain the
       ids are commit-ordered: `writeAudit` (the only writer) takes the chain head FOR UPDATE
       before its INSERT draws the id, so no row of a chain can commit while a lower id of the
       same chain is still in flight. A per-chain mark therefore never passes an uncommitted
       row, whatever either clock says — which a "five minutes old" rule on `at` could not
       promise once the business clock moved backwards (`pnpm clock reset` in a demo would
       have stalled the ship behind every row written "in the future").

   THE INDEX ADMINISTRATOR'S CHAINS ARE READ AS app_index (0052, debt #46). The operating side no
   longer reads, writes or moves an index chain (`staff_no_index_chain`), so every read here would
   simply not see one — and the verifier would page a false break for a chain the anchor named, the
   anchor would stop covering it, and the ship would stop copying it. Each job therefore reads the
   index chains through `withIndex`, whose window is exactly those chains and which holds no UPDATE
   or DELETE on them (0012): the same "cannot alter what it verifies" as the staff read. Which chain
   is whose is `ops.is_index_chain`, asked once per run. */
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { addDaysToIsoZ } from '@/adapters/shared/time'
import { anchorDigest, canonicalHeads, formatAnchorHeads, parseAnchorHeads, verifyChain, type AnchoredHead, type AuditRow } from '@/domain/audit'
import { clock } from '@/lib/clock'
import { isHardened } from '@/lib/env/app-env'
import { count, stamp } from '@/lib/fmt'
import { log } from '@/lib/log'
import { withIndex } from '@/lib/db/withSession'
import { raiseIndexAlert } from '@/lib/jobs/index'
import { anchorFor, isChainKey, readAuditChain, readChainHead, readChainHeads, readChainSince, readLatestAnchor, type ChainHead, type StoredChainVerdict } from '@/lib/queries/admin/audit'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { asStaff, raw, rows, type Tx } from '@/lib/queries/auth/sql'

export interface AuditJobSummary {
  kind: 'audit_verify' | 'audit_ship'
  at: string
  examined: number
  changed: number
  detail: Record<string, unknown>
}

/** Page once: nothing is written while an unacknowledged alert on the same subject is open,
 *  so an hourly job that keeps meeting the same problem does not bury the pager. */
async function pageOnce(a: { title: string; body: string; subjectRef: string }): Promise<void> {
  await asStaff(null, (tx) =>
    rows(
      tx,
      raw`insert into ops.internal_alert (severity, title, body, subject_ref, paged_at)
          select 1, ${a.title}, ${a.body}, ${a.subjectRef}, ${clock().iso()}::timestamptz
           where not exists (select 1 from ops.internal_alert
                              where subject_ref = ${a.subjectRef} and acknowledged_at is null)`,
    ),
  )
}

// ── the two sides of the chains (0052) ──────────────────────────────────────────────

/** A transaction as the index administrator's role, for the chains 0052 keeps on that side. */
function asIndexReader<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withIndex({ userId: null, role: null }, fn)
}

/** Which side reads a chain. */
type Side = 'staff' | 'index'

/** Every chain head on record: the operating side's (every tenant and the platform chain), and
 *  the index administrator's, read as app_index. */
async function allChainHeads(): Promise<ChainHead[]> {
  const staff = await asStaff(null, (tx) => readChainHeads(tx))
  const index = await asIndexReader((tx) => readChainHeads(tx))
  const out = new Map<string, ChainHead>()
  for (const h of [...staff, ...index]) out.set(h.chainKey, h)
  return [...out.values()].sort((a, b) => (a.chainKey < b.chainKey ? -1 : a.chainKey > b.chainKey ? 1 : 0))
}

/** The chains among `keys` that are an index administrator's (`ops.is_index_chain`), asked once.
 *  A key that is not a uuid is nobody's chain and stays on the operating side. */
async function indexChainsAmong(keys: readonly string[]): Promise<Set<string>> {
  const asked = keys.filter(isChainKey)
  if (asked.length === 0) return new Set()
  const found = await asStaff(null, (tx) =>
    rows<{ chain_key: string }>(
      tx,
      raw`select k as chain_key from unnest(string_to_array(${asked.join(',')}, ',')) k where ops.is_index_chain(k::uuid)`,
    ),
  )
  return new Set(found.map((r) => r.chain_key))
}

// ── audit_verify ────────────────────────────────────────────────────────────────────

/* The chain as `writeAudit` hashed it — `readAuditChain` (lib/queries/admin/audit.ts) is the
   one read every verifier shares. This job used to assemble the row itself from `at::text`,
   `ip::text` and a text-sorted id, and so would have paged a Sev-1 for every chain in the
   company every night (Wave 0 T3; the reasons are written up beside the read). */
async function eventsOf(chainKey: string, side: Side): Promise<{ head: ChainHead | null; rows: (AuditRow & { id: string })[] }> {
  // One transaction, the head FIRST and the rows up to it second (fix round, verifier 3 #2):
  // reading every head up front and each chain later paged a false "head" break for any chain
  // written to in between — the platform chain on every sign-in. An index chain is read as
  // app_index (0052).
  const read = async (tx: Tx) => {
    const head = await readChainHead(tx, chainKey)
    return { head, rows: await readAuditChain(tx, chainKey, head?.lastId ?? null) }
  }
  return side === 'index' ? asIndexReader(read) : asStaff(null, read)
}

/** How many breaks one alert names before it says "and N more". */
const BREAKS_NAMED = 20

/** Verifies every chain. A break pages once per broken chain and never throws — a job
 *  that crashes on the first tamper it finds would stop checking the rest of the company.
 *  The chains are every head on record AND every chain the last anchor named: a chain whose
 *  head row was deleted with all its events is still looked for. */
export async function auditVerify(): Promise<AuditJobSummary> {
  const heads = await allChainHeads()
  const anchor = await asStaff(null, (tx) => readLatestAnchor(tx))
  const keys = [...new Set([...heads.map((h) => h.chainKey), ...(anchor?.heads.map((h) => h.chain_key) ?? [])])].sort()
  const onIndex = await indexChainsAmong(keys)

  let broken = 0
  let events = 0
  let indexChains = 0
  let indexBroken = 0
  const brokenChains: string[] = []
  const verdicts: Record<string, StoredChainVerdict> = {}
  for (const key of keys) {
    const side: Side = onIndex.has(key) ? 'index' : 'staff'
    const { head, rows: chainRows } = await eventsOf(key, side)
    const verdict = verifyChain(chainRows, { chainKey: key, head, anchor: anchorFor(anchor, key) })
    const named = verdict.breaks.slice(0, BREAKS_NAMED).map((b) => `${b.id ? `row ${b.id}` : `position ${b.index}`} (${b.reason})`)
    const more = verdict.breaks.length > BREAKS_NAMED ? `, and ${verdict.breaks.length - BREAKS_NAMED} more` : ''
    const body = `chain ${key} fails verification at ${verdict.breaks.length} place(s) of ${chainRows.length} rows: ${named.join(', ')}${more}. A halt should be proposed by an officer (08 §11); this job does not write one.`
    if (side === 'index') {
      // An index administrator's chain (0052): verified as app_index, and its verdict — its size,
      // its broken rows — stays off this run's record, which the operating side reads at
      // /admin/audit; only the two counts do. A break pages the index administrator
      // (`index_audit:<key>`, the subject lib/jobs/index.ts's own verifier pages under, so the two
      // never page twice), which 0705 keeps off the operating side's pager. The regulator reads
      // both. The hourly anchor still carries its head — a hash and a row id, never a row — so the
      // chain stays protected outside the database.
      indexChains++
      if (verdict.ok) continue
      indexBroken++
      await asIndexReader((tx) => raiseIndexAlert(tx, { severity: 1, title: 'index.audit.chain_broken', body, subjectRef: `index_audit:${key}` }))
      continue
    }
    events += chainRows.length
    verdicts[key] = { ok: verdict.ok, events: chainRows.length, breaks: verdict.breaks.length, firstBreakId: verdict.breaks.find((b) => b.id)?.id ?? null }
    if (verdict.ok) continue
    broken++
    brokenChains.push(key)
    await pageOnce({ title: 'audit chain broken', body, subjectRef: `audit_chain:${key}` })
  }
  return {
    kind: 'audit_verify',
    at: clock().iso(),
    examined: keys.length,
    changed: 0,
    detail: { chains: keys.length - indexChains, events, broken, brokenChains: brokenChains.join(',') || null, anchorDigest: anchor?.digest ?? null, verdicts, indexChains, indexBroken },
  }
}

// ── the anchor (SEC-032) ────────────────────────────────────────────────────────────

/** The template the anchor mail uses (adapters/mock/templates.ts; body in mail.json). */
export const ANCHOR_TEMPLATE = 'audit.anchor'

/** The seats that receive the anchor: every active compliance seat of the operating desk.
 *  Written into the query as literals — a Drizzle array parameter expands to a row, not an
 *  array (the defect lib/notify/security.ts met first). */
const ANCHOR_ROLES = raw`('compliance', 'head_compliance')`

type Recipient = { email: string; locale: 'en' | 'tr' }

/** `AUDIT_ANCHOR_TO`: the external auditor's addresses, comma-separated (English mail). */
export function auditorAddresses(env: Readonly<Record<string, string | undefined>> = process.env): string[] {
  return (env.AUDIT_ANCHOR_TO ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter((a) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(a))
}

async function anchorRecipients(): Promise<Recipient[]> {
  const seats = await asStaff(null, (tx) =>
    rows<{ email: string; locale: string | null }>(
      tx,
      raw`select distinct auth.email_for_mail(u.id) as email, u.locale
            from auth.member m
            join auth."user" u on u.id = m.user_id
            join core.tenant t on t.id = m.organization_id
           where t.org_type = 'te_staff' and u.status = 'active' and u.banned = false
             and exists (select 1 from unnest(string_to_array(m.role, ',')) r(role) where trim(r.role) in ${ANCHOR_ROLES})`,
    ),
  )
  const out = new Map<string, Recipient>()
  for (const s of seats) out.set(s.email.toLowerCase(), { email: s.email, locale: s.locale === 'tr' ? 'tr' : 'en' })
  for (const a of auditorAddresses()) if (!out.has(a.toLowerCase())) out.set(a.toLowerCase(), { email: a, locale: 'en' })
  return [...out.values()]
}

export type AnchorSummary = { at: string; digest: string; chains: number; recipients: number; sent: number; failed: number; heads: AnchoredHead[] }

/** Reads every chain head, mails their digest, and returns what was anchored — which the run
 *  keeps (`detail.anchor`), so the list the digest covers can be produced later. A mail that
 *  cannot be queued, or nobody to send it to, pages; it never stops the ship. */
export async function sendAnchor(at: string = clock().iso()): Promise<AnchorSummary> {
  // Every chain, the index administrator's included (0052): an anchor that left them out would
  // stop protecting the chains the operating side can no longer see.
  const heads = await allChainHeads()
  const anchored = canonicalHeads(heads.map((h) => ({ chain_key: h.chainKey, last_id: h.lastId, last_hash: h.lastHash })))
  const digest = anchorDigest(anchored)
  let recipients: Recipient[] = []
  try {
    recipients = await anchorRecipients()
  } catch (e) {
    log.error('admin.audit_anchor.recipients_failed', { error: e })
  }
  let sent = 0
  let failed = 0
  for (const r of recipients) {
    try {
      await enqueueOutbox({
        to: r.email,
        template: ANCHOR_TEMPLATE,
        locale: r.locale,
        // The heads themselves, one per line (fix round, verifier 3 #3): the list the digest
        // covers must live OUTSIDE the database, or whoever rewrites the chain rewrites it too.
        vars: { time: stamp(at), chains: count(anchored.length), digest, heads: formatAnchorHeads(anchored) },
        // One mail per recipient per distinct state: an hour with no new event re-sends nothing.
        idempotencyKey: `audit-anchor:${digest}:${r.email.toLowerCase()}`,
      })
      sent++
    } catch (e) {
      failed++
      log.error('admin.audit_anchor.mail_failed', { error: e })
    }
  }
  if (recipients.length === 0 || failed > 0) {
    await pageOnce({
      title: 'audit anchor not sent',
      body:
        recipients.length === 0
          ? 'The hourly audit chain heads could not be mailed: there is no active compliance seat and AUDIT_ANCHOR_TO is empty. Until someone receives them, nothing outside the database can show that the chain was not rewritten (SEC-032).'
          : `The hourly audit chain heads (digest ${digest}) could not be mailed to ${failed} of ${recipients.length} recipient(s). The heads are kept on this run; resend them (SEC-032).`,
      subjectRef: 'audit_anchor',
    })
  }
  return { at, digest, chains: anchored.length, recipients: recipients.length, sent, failed, heads: anchored }
}

// ── checking the database against a MAILED anchor (SEC-032, fix round) ───────────────

/* WHAT THE NIGHTLY VERDICT CANNOT SEE. `audit_verify` compares every chain with the latest
   anchor stored in `ops.job_run` — and that copy is inside the database it protects: whoever can
   delete a row and move a head can rewrite that anchor too, and the nightly run then answers
   "intact". The anchor that actually holds is the one in the recipients' mailboxes. This check
   takes such a mail (its body as received, or the heads alone) and verifies every chain it names
   against it: the digest recomputed from the listed heads must be the mailed one, each chain must
   still hold its mailed head at that row, and the chain must verify with that head as its anchor.
   Run it by hand when an anchor is in question, or on a schedule once the mail is archived. */
export type MailedAnchorVerdict = {
  digestOk: boolean | null
  chains: number
  broken: string[]
  byChain: Record<string, { ok: boolean; events: number; breaks: number; firstBreakId: string | null }>
}

export async function verifyAgainstMailedAnchor(mail: string, mailedDigest?: string | null): Promise<MailedAnchorVerdict> {
  const heads = parseAnchorHeads(mail)
  const digestFromMail = mailedDigest ?? /\b([0-9a-f]{64})\b/i.exec(mail.split(/\r?\n/).find((l) => /^\s*[0-9a-f]{64}\s*$/i.test(l)) ?? '')?.[1] ?? null
  const digestOk = digestFromMail ? anchorDigest(heads) === digestFromMail.toLowerCase() : null
  const byChain: MailedAnchorVerdict['byChain'] = {}
  const broken: string[] = []
  const onIndex = await indexChainsAmong(heads.map((h) => h.chain_key))
  for (const h of heads) {
    const { head, rows: chainRows } = await eventsOf(h.chain_key, onIndex.has(h.chain_key) ? 'index' : 'staff')
    const verdict = verifyChain(chainRows, {
      chainKey: h.chain_key,
      head,
      anchor: h.last_id ? { lastId: h.last_id, lastHash: h.last_hash } : null,
    })
    byChain[h.chain_key] = { ok: verdict.ok, events: chainRows.length, breaks: verdict.breaks.length, firstBreakId: verdict.breaks.find((b) => b.id)?.id ?? null }
    if (!verdict.ok) broken.push(h.chain_key)
  }
  return { digestOk, chains: heads.length, broken, byChain }
}

// ── audit_ship ──────────────────────────────────────────────────────────────────────

export type ShipTarget =
  | { ok: true; kind: 'dir'; dir: string }
  | { ok: true; kind: 's3'; bucket: string; retentionDays: number }
  | { ok: false; reason: 'vercel_function_filesystem' | 'unset_in_production' | 'temporary_directory' | 's3_unconfigured'; dir: string | null }

/** Where the ship may write, or why it may not. A copy of the audit chain that vanishes with
 *  the process is not a copy: a Vercel function's filesystem never persists, and a temporary
 *  directory in production is not somewhere an auditor can come back to. Pure.
 *
 *  THE HARDENED TIERS SHIP TO S3 (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/secrets/audit": "audit archive
 *  bucket with Object Lock compliance mode (`shipTarget()` returns `s3` in hardened tiers)"; CONNECT LIST row 4). In
 *  staging and production the target is `S3_BUCKET_AUDIT`, each object locked in COMPLIANCE mode for
 *  `S3_AUDIT_RETENTION_DAYS` days — nobody, the root account included, deletes or overwrites it before then
 *  (adapters/real/aws/s3.ts `putLocked`). Missing either name is `s3_unconfigured`: the ship pages and keeps its marks,
 *  so the next run with the bucket ships from the same rows. `AUDIT_SHIP_DIR` is the dev tier's target only (debt #5),
 *  and a dev process on Vercel (a preview) still has no directory that persists. */
export function shipTarget(env: Readonly<Record<string, string | undefined>> = process.env): ShipTarget {
  const configured = env.AUDIT_SHIP_DIR?.trim() || null
  if (isHardened(env)) {
    const bucket = env.S3_BUCKET_AUDIT?.trim() || null
    const days = (env.S3_AUDIT_RETENTION_DAYS ?? '').trim()
    const retentionDays = /^\d{1,5}$/.test(days) ? Number.parseInt(days, 10) : 0
    if (!bucket || retentionDays < 1) return { ok: false, reason: 's3_unconfigured', dir: null }
    return { ok: true, kind: 's3', bucket, retentionDays }
  }
  if (env.VERCEL === '1') return { ok: false, reason: 'vercel_function_filesystem', dir: configured }
  if (configured === null) return { ok: true, kind: 'dir', dir: '.data/audit-ship' }
  return { ok: true, kind: 'dir', dir: configured }
}

/** Why the ship did not run, in a sentence for the page. */
function refusalSentence(t: Extract<ShipTarget, { ok: false }>): string {
  switch (t.reason) {
    case 'vercel_function_filesystem':
      return 'a Vercel function filesystem does not persist'
    case 'unset_in_production':
      return 'AUDIT_SHIP_DIR is not set in production'
    case 'temporary_directory':
      return `AUDIT_SHIP_DIR (${t.dir}) is a temporary directory`
    case 's3_unconfigured':
      return 'S3_BUCKET_AUDIT or S3_AUDIT_RETENTION_DAYS is not set; a hardened tier ships to the Object Lock bucket'
  }
}

/* THE MARKS ARE WHERE THE RUNNER PUT THEM (25 Sep 2026). `runKind` (lib/jobs/runner.ts) stores
   the job's whole return value as `ops.job_run.detail`, so this job's own `detail` sits one level
   down. The old read looked for a top-level `detail.lastId`, found nothing, and every scheduled
   ship started again from the first row. Both shapes are read, the runner's first. A mark only
   ever rises, so each chain's mark is the highest any recent successful ship reached — which also
   holds when two runs share a `started_at` (a pinned demo clock). A run from before the per-chain
   marks left one `lastId`: it stands in for every chain it did not name. */
type ShipMarks = { byChain: Record<string, string>; floor: string | null }

async function lastShippedMarks(): Promise<ShipMarks> {
  return asStaff(null, async (tx) => {
    const recent = raw`select detail from ops.job_run where kind = 'audit_ship' and status = 'done' order by started_at desc, finished_at desc limit 24`
    const marks = await rows<{ chain_key: string; last_id: string }>(
      tx,
      raw`select m.key as chain_key, max(m.value::bigint)::text as last_id
            from (${recent}) r, jsonb_each_text(coalesce(r.detail->'detail'->'marks', r.detail->'marks', '{}'::jsonb)) m
           group by m.key`,
    )
    const floor = await rows<{ last_id: string | null }>(
      tx,
      raw`select max(coalesce(r.detail->'detail'->>'lastId', r.detail->>'lastId')::bigint)::text as last_id from (${recent}) r
           where coalesce(r.detail->'detail'->'marks', r.detail->'marks') is null`,
    )
    return { byChain: Object.fromEntries(marks.map((x) => [x.chain_key, x.last_id])), floor: floor[0]?.last_id ?? null }
  })
}

const byId = (a: { id: string }, b: { id: string }) => {
  const x = BigInt(a.id)
  const y = BigInt(b.id)
  return x < y ? -1 : x > y ? 1 : 0
}

/** Anchors, then exports every `ops.audit_event` row above its chain's mark, as one JSONL file in
 *  numeric write order, plus a manifest naming the file's sha256 (ADR-05: the ship is itself an
 *  evidentiary artefact, so its own integrity has to be checkable). A directory that does not
 *  persist is refused and paged; the marks stay where they were, so the next ship to a real
 *  directory starts from the same rows. */
export async function auditShip(): Promise<AuditJobSummary> {
  const at = clock().iso()
  const anchor = await sendAnchor(at)

  const prior = await lastShippedMarks()
  const target = shipTarget()
  if (!target.ok) {
    await pageOnce({
      title: 'audit ship refused',
      body: `The hourly audit export did not run: ${refusalSentence(target)}. Ship to storage that outlives the process (debt #5; CONNECT LIST row 4). The chain heads were still mailed (digest ${anchor.digest}).`,
      subjectRef: `audit_ship:${target.reason}`,
    })
    return {
      kind: 'audit_ship',
      at,
      examined: 0,
      changed: 0,
      detail: { shipped: 0, lastId: null, marks: prior.byChain, manifestSha256: null, dir: target.dir, refused: target.reason, anchor },
    }
  }

  // Chain by chain from its own mark (index-usable), then one file in numeric write order: the
  // lines are re-verifiable outside the database with `verifyChain` alone, chain by chain.
  const marks: Record<string, string> = { ...prior.byChain }
  // Each side's chains in its own transaction: the operating side's as staff, the index
  // administrator's as app_index (0052).
  const shipSide = async (tx: Tx): Promise<(AuditRow & { id: string })[]> => {
    const out: (AuditRow & { id: string })[] = []
    for (const head of await readChainHeads(tx)) {
      const since = marks[head.chainKey] ?? prior.floor
      const chainRows = await readChainSince(tx, head.chainKey, since)
      if (chainRows.length > 0) marks[head.chainKey] = chainRows[chainRows.length - 1]!.id
      out.push(...chainRows)
    }
    return out
  }
  const staffRows = await asStaff(null, shipSide)
  const indexRows = await asIndexReader(shipSide)
  const found = [...staffRows, ...indexRows].sort(byId)
  const dir = target.kind === 'dir' ? target.dir : `s3://${target.bucket}/audit-ship/`
  const fileStamp = at.replace(/[:.]/g, '-')
  let shipped = 0
  let manifestHash: string | null = null
  if (found.length > 0) {
    const jsonl = found.map((r) => JSON.stringify(r)).join('\n') + '\n'
    manifestHash = createHash('sha256').update(jsonl, 'utf8').digest('hex')
    const manifest = JSON.stringify({ file: `audit-ship-${fileStamp}.jsonl`, rows: found.length, sha256: manifestHash, shippedAt: at, anchorDigest: anchor.digest }, null, 2)
    if (target.kind === 'dir') {
      await mkdir(target.dir, { recursive: true })
      await writeFile(join(target.dir, `audit-ship-${fileStamp}.jsonl`), jsonl, 'utf8')
      await writeFile(join(target.dir, `audit-ship-${fileStamp}.manifest.json`), manifest, 'utf8')
    } else {
      // Object Lock, COMPLIANCE mode, until the retention ends (adapters/real/aws/s3.ts `putLocked`): the file first,
      // then the manifest that names its sha256 — a manifest never points at a file that is not there.
      const { createS3AuditArchive } = await import('@/adapters/real/aws/s3')
      const archive = createS3AuditArchive()
      const retainUntil = addDaysToIsoZ(at, target.retentionDays)
      const enc = new TextEncoder()
      await archive.putLocked(`audit-ship/audit-ship-${fileStamp}.jsonl`, enc.encode(jsonl), 'application/x-ndjson', retainUntil)
      await archive.putLocked(`audit-ship/audit-ship-${fileStamp}.manifest.json`, enc.encode(manifest), 'application/json', retainUntil)
    }
    shipped = found.length
  }
  // `lastId` is the highest id this run shipped — kept for the readers of the old shape.
  const lastId = found.length > 0 ? found[found.length - 1]!.id : null
  return {
    kind: 'audit_ship',
    at,
    examined: found.length,
    changed: shipped,
    detail: { shipped, lastId, marks, manifestSha256: manifestHash, dir, refused: null, anchor },
  }
}

export const ADMIN_AUDIT_JOBS = { audit_verify: auditVerify, audit_ship: auditShip } as const

export async function runAdminAuditJob(kind: keyof typeof ADMIN_AUDIT_JOBS): Promise<AuditJobSummary> {
  try {
    return await ADMIN_AUDIT_JOBS[kind]()
  } catch (e) {
    log.error('admin.audit_job.failed', { kind, error: e })
    throw e
  }
}
