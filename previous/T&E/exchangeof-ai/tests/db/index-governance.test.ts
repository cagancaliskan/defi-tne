/* Layer 3: the thresholds, the flag, the suspension, the oversight composition and GOV1.
   Invariant 20 and ADR-16 in the database, where they cannot be forgotten. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeDocument, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('index-governance')

async function series(code = `TE.azure_ptu.we.D2.6_12m.${Math.random().toString(36).slice(2, 8)}`) {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO index.series (code, display_name, instrument, region, data_class, tenor_bucket, unit)
    VALUES (${code}, ${code}, 'azure_ptu', ${`r-${Math.random().toString(36).slice(2, 8)}`}, 'D2', '6_12m', 'PTU-month')
    RETURNING id
  `
  return row.id
}

function point(seriesId: string, over: Record<string, unknown> = {}) {
  return db.migrator`
    INSERT INTO index.series_point (series_id, as_of, value, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
                                    flagged, flag_reason, methodology_version, published_at, revised_at)
    VALUES (${seriesId}, ${(over.asOf as string) ?? '2026-09-01'}, '100.0000000000', 'USD',
            ${(over.nTx as number) ?? 5}, ${(over.nPairs as number) ?? 3},
            ${(over.pairShare as string) ?? '0.4000'}, ${(over.contributorShare as string) ?? '0.3000'},
            ${(over.flagged as boolean) ?? false}, ${(over.flagReason as string) ?? null}, 'ref-v0',
            ${(over.publishedAt as string) ?? null}, ${(over.revisedAt as string) ?? null})
  `
}

describe('the four thresholds (Invariant 20)', () => {
  it('accepts 5 transactions from 3 pairs at exactly the caps', async () => {
    const s = await series()
    await expect(point(s)).resolves.toBeDefined()
  })

  it('refuses an unflagged point with 4 transactions', async () => {
    const s = await series()
    await expect(point(s, { nTx: 4 })).rejects.toMatchObject({ constraint_name: 'series_point_threshold' })
  })

  it('refuses an unflagged point with 2 pairs', async () => {
    const s = await series()
    await expect(point(s, { nPairs: 2 })).rejects.toMatchObject({ constraint_name: 'series_point_threshold' })
  })

  it('refuses an unflagged point whose largest pair is 41%', async () => {
    const s = await series()
    await expect(point(s, { pairShare: '0.4100' })).rejects.toMatchObject({ constraint_name: 'series_point_threshold' })
  })

  it('refuses an unflagged point whose largest contributor is 31%', async () => {
    const s = await series()
    await expect(point(s, { contributorShare: '0.3100' })).rejects.toMatchObject({
      constraint_name: 'series_point_threshold',
    })
  })

  it('accepts all of those when the point is flagged and says why', async () => {
    const s = await series()
    await expect(point(s, { nTx: 4, nPairs: 2, flagged: true, flagReason: 'below_threshold' })).resolves.toBeDefined()
  })

  it('refuses a flag with no reason', async () => {
    const s = await series()
    await expect(point(s, { nTx: 4, flagged: true })).rejects.toMatchObject({
      constraint_name: 'series_point_flag_has_reason',
    })
  })
})

describe('revision: once, inside 48 hours', () => {
  it('refuses a second revision', async () => {
    const s = await series()
    await expect(
      db.migrator`
        INSERT INTO index.series_point (series_id, as_of, revision_no, value, currency, n_tx, n_pairs, max_pair_share, max_contributor_share, flagged, methodology_version)
        VALUES (${s}, '2026-09-01', 2, '1.0000000000', 'USD', 5, 3, 0.3, 0.2, false, 'ref-v0')
      `,
    ).rejects.toMatchObject({ constraint_name: 'series_point_one_revision' })
  })

  it('refuses a revision 49 hours after publication', async () => {
    const s = await series()
    await expect(
      point(s, { publishedAt: '2026-09-01T00:00:00Z', revisedAt: '2026-09-03T01:00:00Z' }),
    ).rejects.toMatchObject({ constraint_name: 'series_point_revision_window' })
  })

  it('accepts a revision at 47 hours', async () => {
    // Flagged, so this is about the revision window and not about GOV1 (tested below).
    const s = await series()
    await expect(
      point(s, {
        nTx: 2, nPairs: 1, flagged: true, flagReason: 'below_threshold',
        publishedAt: '2026-09-01T00:00:00Z', revisedAt: '2026-09-02T23:00:00Z',
      }),
    ).resolves.toBeDefined()
  })
})

describe('three flagged days suspend the series', () => {
  it('suspends on the third, not the second', async () => {
    const s = await series()
    await point(s, { asOf: '2026-09-01', nTx: 1, nPairs: 1, flagged: true, flagReason: 'below_threshold' })
    await point(s, { asOf: '2026-09-02', nTx: 1, nPairs: 1, flagged: true, flagReason: 'below_threshold' })
    let [row] = await db.migrator<{ suspended_at: Date | null }[]>`SELECT suspended_at FROM index.series WHERE id = ${s}`
    expect(row.suspended_at).toBeNull()
    await point(s, { asOf: '2026-09-03', nTx: 1, nPairs: 1, flagged: true, flagReason: 'below_threshold' })
    ;[row] = await db.migrator<{ suspended_at: Date | null }[]>`SELECT suspended_at FROM index.series WHERE id = ${s}`
    expect(row.suspended_at).not.toBeNull()
  })
})

describe('GOV1 · the publish guard', () => {
  it('refuses the first unflagged publication before the entity record exists', async () => {
    const s = await series()
    await expect(point(s, { publishedAt: '2026-09-01T00:00:00Z' })).rejects.toThrow(/gov1_entity_missing/)
  })

  it('allows a flagged assessment to publish without one', async () => {
    const s = await series()
    await expect(
      point(s, { nTx: 2, nPairs: 1, flagged: true, flagReason: 'below_threshold', publishedAt: '2026-09-01T00:00:00Z' }),
    ).resolves.toBeDefined()
  })

  it('allows the unflagged publication once the administrator is a registered entity with an independent chair', async () => {
    const chair = await makeUser(db)
    await db.migrator`
      INSERT INTO index.entity_record (legal_name, registration_number, jurisdiction, incorporated_at, independent_chair_user_id)
      VALUES ('Exchange of AI Index Ltd', 'TR-000123', 'TR', '2026-02-01', ${chair})
    `
    const s = await series()
    await expect(point(s, { publishedAt: '2026-09-01T00:00:00Z' })).resolves.toBeDefined()
  })

  it('refuses publication on a suspended series', async () => {
    const s = await series()
    await db.migrator`UPDATE index.series SET suspended_at = ops.now(), suspended_reason = 'test', state = 'suspended' WHERE id = ${s}`
    await expect(point(s, { asOf: '2026-09-10', publishedAt: '2026-09-10T00:00:00Z' })).rejects.toThrow(/series_suspended/)
  })
})

describe('ADR-16 · the oversight committee must be constituted', () => {
  async function decision() {
    const doc = await makeDocument(db, null, 'oversight_minutes')
    return db.migrator`
      INSERT INTO index.oversight_decision (kind, subject_ref, outcome, minutes_document_id)
      VALUES ('methodology_change', 'ref-v1', 'accepted', ${doc})
    `
  }

  it('refuses a decision when there is no committee', async () => {
    await expect(decision()).rejects.toThrow(/there is no active oversight committee/)
  })

  it('refuses a committee that is not majority independent', async () => {
    for (const independent of [true, false, false]) {
      const u = await makeUser(db)
      await db.migrator`
        INSERT INTO index.oversight_member (user_id, display_name, independent, no_venue_volume_interest, appointed_at)
        VALUES (${u}, 'M', ${independent}, true, '2026-01-01T00:00:00Z')
      `
    }
    await expect(decision()).rejects.toThrow(/majority must be independent/)
  })

  it('accepts once a majority is independent, one has no venue volume interest, and providers are under half', async () => {
    const provider = await makeTenant(db, { orgType: 'provider' })
    for (const u of [await makeUser(db), await makeUser(db)]) {
      await db.migrator`
        INSERT INTO index.oversight_member (user_id, display_name, independent, no_venue_volume_interest, appointed_at)
        VALUES (${u}, 'M', true, true, '2026-01-01T00:00:00Z')
      `
    }
    expect(provider.id).toBeTruthy()
    await expect(decision()).resolves.toBeDefined()
  })
})
