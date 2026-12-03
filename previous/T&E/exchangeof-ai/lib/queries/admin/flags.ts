/* /admin/flags — ops.feature_flag (db/migrations/1000_admin_flags.sql). */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsAdmin, rows, toIso } from './sql'

export const KNOWN_FLAG_KEYS = ['mfa', 'market_mode_3', 'csv_only', 'demo_clock'] as const
export type FlagKey = (typeof KNOWN_FLAG_KEYS)[number]

export type FlagRow = { key: string; enabled: boolean; note: string | null; updatedAt: string | null }

export async function listFlags(session: AppSession): Promise<FlagRow[]> {
  const found = await readAsAdmin(session, needOf('admin/flags.listFlags'), (tx) => rows<{ key: string; enabled: boolean; note: string | null; updated_at: string | null }>(tx, raw`select key, enabled, note, updated_at::text from ops.feature_flag order by key`))
  const present = new Map(found.map((r) => [r.key, r]))
  return KNOWN_FLAG_KEYS.map((key) => {
    const r = present.get(key)
    return { key, enabled: r?.enabled ?? false, note: r?.note ?? null, updatedAt: toIso(r?.updated_at ?? null) }
  })
}
