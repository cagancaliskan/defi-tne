/* Invariant 21 — PRD §2.8; integrity.md §5 #7 (the Azure cliff buckets); 05 §2.8.
   SOURCE  the eight alert types, exactly; the cliff variant of commitment_expiring uses the
           buckets cliff-90/30/7 from the fixed policy date; strand_risk_critical CCs the finance
           role; ingest_stale also pages the internal pager.
   CATALOG the dedupe UNIQUE index on (tenant_id, coalesce(commitment_id), alert_type, bucket).
   DATA    the walkthrough seed carries every type and a cliff-90 bucket. */
import { afterAll, describe, expect, it } from 'vitest'

import { ALERT_TYPE } from '@/domain/enums'
import { catalog, closePerimeterDb, code, describeDb } from '../helpers/perimeter'

const TITLE =
  'Inv 21 · Alerts: the eight PRD §2.8 types, UNIQUE (tenant_id, coalesce(commitment_id), alert_type, bucket), cooldowns, suppression while an open deal exists, Azure cliff as commitment_expiring buckets cliff-90/30/7; strand_risk_critical CCs the finance role; ingest_stale also pages ops.internal_alert'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('exactly the eight PRD §2.8 types', () => {
    expect([...ALERT_TYPE].sort()).toEqual(
      ['commitment_expiring', 'ingest_stale', 'price_change_detected', 'run_rate_break', 'strand_lock_imminent', 'strand_risk_critical', 'strand_risk_opened', 'substitution_signal'].sort(),
    )
  })

  it('the cliff buckets, the open-deal suppression, the finance CC and the internal page are all in the engine', () => {
    const triggers = code('domain/alerts/triggers.ts')
    expect(triggers).toMatch(/cliff-\$\{milestone\}/)
    expect(triggers).toMatch(/2027-02-01|AZURE_EXCHANGE_POLICY_CLIFF/)
    const engine = code('domain/alerts/evaluate.ts') + code('domain/alerts/dedupe.ts')
    expect(engine).toMatch(/openDeal|open_deal|suppress/i)
    expect(engine).toMatch(/cooldown/i)
    const plan = code('lib/report/alert-plan.ts') + code('lib/jobs/alerts.ts')
    expect(plan).toMatch(/finance/)
    expect(plan).toMatch(/internalPager|internal_alert|pager/i)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the dedupe index is the four-column UNIQUE', async () => {
    const [idx] = await catalog((sql) => sql<{ def: string }[]>`SELECT pg_get_indexdef('register.alert_dedupe'::regclass) AS def`)
    expect(idx.def).toMatch(/UNIQUE INDEX alert_dedupe ON register\.alert .*\(tenant_id, COALESCE\(commitment_id, core\.zero_uuid\(\)\), alert_type, bucket\)/)
  })

  it('the walkthrough seed carries all eight types and a cliff bucket', async () => {
    const rows = await catalog((sql) => sql<{ alert_type: string; bucket: string }[]>`SELECT DISTINCT alert_type::text, bucket FROM register.alert`)
    expect(new Set(rows.map((r) => r.alert_type))).toEqual(new Set(ALERT_TYPE))
    expect(rows.some((r) => r.alert_type === 'commitment_expiring' && /^cliff-(90|30|7)$/.test(r.bucket))).toBe(true)
  })
})
