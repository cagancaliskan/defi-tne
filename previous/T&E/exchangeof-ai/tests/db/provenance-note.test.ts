/* 0913 · the source declaration's note, and a review that sees every unusual answer (Round 3 ·
   Stage 4, plan 3b).

     · `manual_review` is open for EVERY unusual answer — promotional, granted, third-party
       acquired (0009's three), and now a dispute or provider notice, delivery not permitted,
       pledged or listed elsewhere — and for a non-empty note; a clean declaration stays closed;
     · the note is at most 500 characters, never the empty string;
     · the seller writes its note with the declaration (the tenant write perimeter, 0040 carried
       forward) and never edits it after; app_staff does not read it (0907 §1), app_compliance does;
     · app_staff still reads `manual_review` (the DROP took its column grant; §3 gives it back), so
       0402's `provenance_review_pending` hold keeps working — and a note alone now holds an offer.

   Real rows against a clone of the migrated template. */
import { describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('provenance_note')

async function sqlstate(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type Answers = Partial<{
  promotional_any: boolean
  granted_any: boolean
  third_party_acquired: boolean
  no_dispute: boolean
  agreement_permits_delivery: boolean
  not_encumbered: boolean
  note: string | null
}>

async function world() {
  const seller = await makeTenant(db, { kybTier: 'T2' })
  const signer = await makeUser(db)
  await addMember(db, seller.id, signer, 'signing_officer')
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  return { seller: seller.id, signer, commitment, rule }
}

async function declare(w: Awaited<ReturnType<typeof world>>, a: Answers): Promise<{ listing: string; manual: boolean }> {
  const listing = await makeListing(db, w.seller, w.commitment, w.rule, { state: 'intake' })
  const [row] = await db.migrator<{ manual_review: boolean }[]>`
    INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, channel, retain_until,
      promotional_any, granted_any, third_party_acquired, no_dispute, agreement_permits_delivery, not_encumbered, note)
    VALUES (${w.seller}, ${listing}, ${w.signer}, 'direct_provider', '2034-09-14',
      ${a.promotional_any ?? false}, ${a.granted_any ?? false}, ${a.third_party_acquired ?? false},
      ${a.no_dispute ?? true}, ${a.agreement_permits_delivery ?? true}, ${a.not_encumbered ?? true}, ${a.note ?? null})
    RETURNING manual_review`
  return { listing, manual: row.manual_review }
}

describe('0913 · manual_review sees every unusual answer and the note', () => {
  it('a clean declaration needs no review', async () => {
    expect((await declare(await world(), {})).manual).toBe(false)
  })

  it('each unusual answer opens the review — the three 0009 read, and the three it left out', async () => {
    const w = await world()
    for (const a of [
      { promotional_any: true },
      { granted_any: true },
      { third_party_acquired: true },
      { no_dispute: false },
      { agreement_permits_delivery: false },
      { not_encumbered: false },
    ] as Answers[]) {
      expect((await declare(w, a)).manual, JSON.stringify(a)).toBe(true)
    }
  })

  it('a note opens the review; whitespace alone is no note', async () => {
    const w = await world()
    expect((await declare(w, { note: 'Bought from a former partner; the provider knows.' })).manual).toBe(true)
    expect((await declare(w, { note: '   ' })).manual).toBe(false)
  })

  it('the note is at most 500 characters and never the empty string', async () => {
    const w = await world()
    expect((await declare(w, { note: 'x'.repeat(500) })).manual).toBe(true)
    await expect(declare(w, { note: 'x'.repeat(501) })).rejects.toMatchObject({ constraint_name: 'provenance_declaration_note_length' })
    await expect(declare(w, { note: '' })).rejects.toMatchObject({ constraint_name: 'provenance_declaration_note_length' })
  })

  it('the generated column cannot be written', async () => {
    const w = await world()
    const { listing } = await declare(w, {})
    expect(await sqlstate(db.migrator`UPDATE compliance.provenance_declaration SET manual_review = true WHERE listing_id = ${listing}`)).toBe('428C9')
  })
})

describe('0913 · who writes and reads the note', () => {
  const asSeller = <T>(w: { seller: string; signer: string }, fn: (tx: Sql) => Promise<T>) =>
    db.as('app_tenant', { tenantId: w.seller, userId: w.signer, roleSlug: 'signing_officer' }, fn)

  it('the seller files its note with the declaration, and cannot edit it after', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.commitment, w.rule, { state: 'intake' })
    const id = await asSeller(w, async (tx) => {
      const [r] = await tx<{ id: string; manual_review: boolean }[]>`
        INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, channel, note, retain_until)
        VALUES (${w.seller}, ${listing}, ${w.signer}, 'direct_provider', 'It came through a reseller we trust.', '2034-09-14')
        RETURNING id, manual_review`
      expect(r.manual_review).toBe(true)
      return r.id
    })
    expect(await sqlstate(asSeller(w, (tx) => tx`UPDATE compliance.provenance_declaration SET note = 'changed' WHERE id = ${id}`))).toBe('42501')
  })

  it('app_staff reads manual_review but not the note; app_compliance reads both', async () => {
    const w = await world()
    const { listing } = await declare(w, { note: 'A note for compliance.' })
    const staff = await db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx<{ manual_review: boolean }[]>`SELECT manual_review FROM compliance.provenance_declaration WHERE listing_id = ${listing}`)
    expect(staff[0]?.manual_review).toBe(true)
    expect(await sqlstate(db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT note FROM compliance.provenance_declaration WHERE listing_id = ${listing}`))).toBe('42501')
    const compliance = await db.as('app_compliance', { roleSlug: 'compliance' }, (tx) => tx<{ note: string }[]>`SELECT note FROM compliance.provenance_declaration WHERE listing_id = ${listing}`)
    expect(compliance[0]?.note).toBe('A note for compliance.')
  })

  it('the perimeter function names the note in the declaration\'s INSERT list, and grants no UPDATE', async () => {
    const [r] = await db.admin<{ ins: boolean; upd: boolean }[]>`
      SELECT has_column_privilege('app_tenant', 'compliance.provenance_declaration', 'note', 'INSERT') AS ins,
             has_column_privilege('app_tenant', 'compliance.provenance_declaration', 'note', 'UPDATE') AS upd`
    expect(r).toEqual({ ins: true, upd: false })
    await db.migrator`SELECT ops.apply_tenant_write_perimeter()`
    const [again] = await db.admin<{ ins: boolean }[]>`SELECT has_column_privilege('app_tenant', 'compliance.provenance_declaration', 'note', 'INSERT') AS ins`
    expect(again.ins).toBe(true)
  })
})

/** g_listed's answer for the listing: `ok`, or the reason code it refused with. */
async function gListed(listing: string): Promise<string> {
  try {
    await db.migrator`SELECT market.guard_listing('g_listed', l) FROM market.listing l WHERE l.id = ${listing}`
    return 'ok'
  } catch (e) {
    const err = e as { detail?: string; message?: string }
    return /reason=([a-z0-9_]+)/.exec(err.detail ?? '')?.[1] ?? (err.message ?? '?')
  }
}

describe('0913 × 0402 · a declaration under review holds the offer, whatever opened it', () => {
  it('a dispute answer and a note each hold `listed` (provenance_review_pending); cleared lets it on', async () => {
    const w = await world()
    for (const a of [{ no_dispute: false }, { note: 'Pledged once, released in June.' }] as Answers[]) {
      const { listing } = await declare(w, a)
      // Everything before the hold in g_listed's order is met: an open corridor and a green band.
      await db.migrator`UPDATE market.listing SET corridor_status = 'open', screen_band = 'green' WHERE id = ${listing}`
      expect(await gListed(listing), JSON.stringify(a)).toBe('provenance_review_pending')
      await db.migrator`UPDATE compliance.provenance_declaration SET decision = 'cleared', reviewed_at = ops.now() WHERE listing_id = ${listing}`
      // Cleared: the next guard in the order answers (no fresh poll on this bare draft).
      expect(await gListed(listing), JSON.stringify(a)).toBe('attestation_stale')
    }
  })
})
